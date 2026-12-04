package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Kết ca kiểm két (đợt Thu ngân 04/12/2026, Việc 10; Q5): mỗi lần kết ca so tiền mặt từ LẦN KẾT CA TRƯỚC (chưa có thì từ đầu ngày)
 * tới lúc này. Két phải có = tiền để lại từ lần trước + tiền mặt thu − tiền mặt hoàn. Chuyển khoản / thẻ / ví không tính vào két.
 */
@Service
public class CashCountService {
    public record Expected(String since, long openingFloat, long cashIn, long cashRefund, long expected) {}

    public record CountInput(Long counted, Long leftFloat, String note) {}

    public record CashCount(String id, String countedAt, String countedBy, String since, long openingFloat, long cashIn,
                            long cashRefund, long expected, long counted, long diff, long leftFloat, String note) {}

    private final JdbcClient jdbc;
    private final CurrentUserService currentUser;
    private final AuditService audit;

    public CashCountService(JdbcClient jdbc, CurrentUserService currentUser, AuditService audit) {
        this.jdbc = jdbc;
        this.currentUser = currentUser;
        this.audit = audit;
    }

    private static long money(BigDecimal b) {
        return b == null ? 0 : b.longValue();
    }

    private record Last(LocalDateTime at, long leftFloat) {}

    public Expected expected() {
        return expected(Times.now().withNano(0), false);
    }

    /** lock = true: khóa lần kết ca mới nhất để hai máy không cùng kết ca một khoảng. */
    private Expected expected(LocalDateTime now, boolean lock) {
        Last last = jdbc.sql("SELECT counted_at, left_float FROM cash_counts ORDER BY counted_at DESC, id DESC LIMIT 1" + (lock ? " FOR UPDATE" : ""))
            .query((rs, n) -> new Last(Db.dateTime(rs, "counted_at"), money(rs.getBigDecimal("left_float")))).optional().orElse(null);
        LocalDateTime since = last != null ? last.at() : now.toLocalDate().atStartOfDay();
        long opening = last != null ? last.leftFloat() : 0;
        // Khoảng (lần kết ca trước, lúc này]; lần đầu trong ngày thì [đầu ngày, lúc này] — khoản thu không bị tính hai lần.
        long[] sums = jdbc.sql("""
                SELECT COALESCE(SUM(CASE WHEN amount > 0 THEN amount END), 0), COALESCE(-SUM(CASE WHEN amount < 0 THEN amount END), 0)
                FROM payments WHERE method = 'cash' AND paid_at """ + (last != null ? ">" : ">=") + " ? AND paid_at <= ?")
            .params(since, now)
            .query((rs, n) -> new long[] {money(rs.getBigDecimal(1)), money(rs.getBigDecimal(2))}).single();
        return new Expected(Times.iso(since), opening, sums[0], sums[1], opening + sums[0] - sums[1]);
    }

    @Transactional
    public CashCount count(CountInput in) {
        long actor = currentUser.requireActor();
        var v = new ValidationException.Collector();
        if (in.counted() == null) v.add("counted", "Nhập số tiền đếm được trong két");
        else if (in.counted() < 0) v.add("counted", "Số tiền không được âm");
        long left = in.leftFloat() == null ? 0 : in.leftFloat();
        if (left < 0) v.add("leftFloat", "Số tiền không được âm");
        else if (in.counted() != null && left > in.counted()) v.add("leftFloat", "Tiền để lại không được lớn hơn số đếm được");
        String note = Vi.collapse(in.note());
        if (note.length() > 300) v.add("note", "Ghi chú tối đa 300 ký tự");
        v.throwIfAny();

        LocalDateTime now = Times.now().withNano(0);
        Expected e = expected(now, true);
        long diff = in.counted() - e.expected();
        jdbc.sql("""
                INSERT INTO cash_counts (counted_at, counted_by, since, opening_float, cash_in, cash_refund, expected, counted, diff, left_float, note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """).params(now, actor, Times.fromIso(e.since()), e.openingFloat(), e.cashIn(), e.cashRefund(), e.expected(), in.counted(),
                diff, left, note.isEmpty() ? null : note).update();
        long id = jdbc.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
        audit.log("cashier", "Kết ca kiểm két", "Két phải có " + InvoiceService.vnd(e.expected()) + ", đếm được " + InvoiceService.vnd(in.counted())
            + (diff == 0 ? " – khớp" : diff < 0 ? " – thiếu " + InvoiceService.vnd(-diff) : " – dư " + InvoiceService.vnd(diff))
            + ", để lại " + InvoiceService.vnd(left) + (note.isEmpty() ? "" : " – " + note), "cash_counts", id);
        return get(id);
    }

    private static final String SELECT = """
            SELECT c.*, u.full_name FROM cash_counts c LEFT JOIN users u ON u.id = c.counted_by
            """;

    private CashCount map(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new CashCount(Ids.str(rs.getLong("id")), Times.iso(Db.dateTime(rs, "counted_at")), rs.getString("full_name"),
            Times.iso(Db.dateTime(rs, "since")), money(rs.getBigDecimal("opening_float")), money(rs.getBigDecimal("cash_in")),
            money(rs.getBigDecimal("cash_refund")), money(rs.getBigDecimal("expected")), money(rs.getBigDecimal("counted")),
            money(rs.getBigDecimal("diff")), money(rs.getBigDecimal("left_float")), rs.getString("note"));
    }

    public CashCount get(long id) {
        return jdbc.sql(SELECT + " WHERE c.id = ?").param(id).query((rs, n) -> map(rs)).single();
    }

    /** Các lần kết ca trong khoảng ngày (mặc định hôm nay, tối đa 31 ngày), mới nhất trước. */
    public List<CashCount> list(String from, String to) {
        LocalDate[] r = InvoiceService.range(from, to);
        return jdbc.sql(SELECT + " WHERE c.counted_at >= ? AND c.counted_at < ? ORDER BY c.counted_at DESC, c.id DESC")
            .params(r[0].atStartOfDay(), r[1].plusDays(1).atStartOfDay()).query((rs, n) -> map(rs)).list();
    }
}
