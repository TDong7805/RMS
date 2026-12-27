package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import com.rms.notification.NotificationService;
import com.rms.warehouse.WarehouseCodes;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * V40 — Kết ca, kiểm két. Quầy có một két tiền mặt, mỗi lúc tối đa một ca két đang mở.
 * <ul>
 *   <li>Mở ca: thu ngân đếm tiền đầu ca có sẵn trong két.</li>
 *   <li>Trong ca: mọi khoản thu tiền mặt tự gắn vào ca (InvoiceService.pay → payments.cash_session_id).</li>
 *   <li>Kết ca: thu ngân đếm tiền trong két; tiền phải có = đầu ca + tiền mặt đã thu (hóa đơn còn hiệu lực).
 *       Có chênh lệch thì bắt buộc ghi lý do và báo Quản lý. Số liệu chụp lại lúc kết ca.</li>
 * </ul>
 * Máy quầy dùng chung: người mở / kết ca là thu ngân chọn trong danh sách (như người thu tiền, KT-09).
 */
@Service
public class CashSessionService {
    /** Tiền đầu ca / tiền đếm tối đa (1 tỷ) — chặn gõ nhầm thêm số 0. */
    static final long MAX_CASH = 1_000_000_000L;
    static final int MAX_RANGE_DAYS = 62;

    public record Session(String id, String code, String status,
                          String openedBy, String openedAt, long openingCash, String openNote,
                          String closedBy, String closedAt,
                          long cashSales, long expectedCash, Long countedCash, Long difference, String closeNote,
                          int paymentCount) {}

    /** Ca đang mở (null nếu chưa mở) + gợi ý tiền đầu ca (số đếm được của ca trước). */
    public record Current(Session session, Long lastCounted, long outsideToday) {}

    /** counted: khoản này có nằm trong tiền phải có không (chỉ hóa đơn còn ở trạng thái Đã thanh toán; dữ liệu cũ có hóa đơn Quản lý hủy trước 19/12/2026 thì không tính). */
    public record CashPayment(String invoiceId, String invoiceCode, String tableCode, long amount, Long cashGiven,
                              String paidAt, String receivedBy, String invoiceStatus, boolean counted) {}

    public record Detail(Session session, List<CashPayment> payments) {}

    public record ListResponse(List<Session> items, int count, long totalShort, long totalOver, long outsideCash) {}

    public record OpenInput(Long openingCash, String note, String cashierId, String cashierPin) {}

    public record CloseInput(Long countedCash, String note, String cashierId, String cashierPin) {}

    private final JdbcClient jdbc;
    private final InvoiceService invoices;
    private final WarehouseCodes codes;
    private final AuditService audit;
    private final NotificationService notifications;
    private final LiveEvents live;

    public CashSessionService(JdbcClient jdbc, InvoiceService invoices, WarehouseCodes codes, AuditService audit,
                              NotificationService notifications, LiveEvents live) {
        this.jdbc = jdbc;
        this.invoices = invoices;
        this.codes = codes;
        this.audit = audit;
        this.notifications = notifications;
        this.live = live;
    }

    /* ------------------------------------------------------------------ Đọc */

    private static final String SELECT = """
        SELECT s.*, uo.full_name AS opener_name, uc.full_name AS closer_name,
               (SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN invoices i ON i.id = p.invoice_id
                WHERE p.cash_session_id = s.id AND p.method = 'cash' AND i.status = 'paid') AS live_sales,
               (SELECT COUNT(*) FROM payments p WHERE p.cash_session_id = s.id AND p.method = 'cash') AS pay_count
        FROM cash_sessions s
        LEFT JOIN users uo ON uo.id = s.opened_by
        LEFT JOIN users uc ON uc.id = s.closed_by
        """;

    private static Long money(ResultSet rs, String col) throws SQLException {
        BigDecimal b = rs.getBigDecimal(col);
        return b == null ? null : b.longValue();
    }

    private static Session map(ResultSet rs, int n) throws SQLException {
        boolean open = "open".equals(rs.getString("status"));
        long opening = money(rs, "opening_cash");
        // Ca đang mở: tính trực tiếp; ca đã kết: số chụp lúc kết ca.
        long sales = open ? money(rs, "live_sales") : money(rs, "cash_sales");
        long expected = open ? opening + sales : money(rs, "expected_cash");
        return new Session(Ids.str(rs.getLong("id")), rs.getString("code"), rs.getString("status"),
            rs.getString("opener_name"), Times.iso(Db.dateTime(rs, "opened_at")), opening, rs.getString("open_note"),
            rs.getString("closer_name"), Times.iso(Db.dateTime(rs, "closed_at")),
            sales, expected, money(rs, "counted_cash"), money(rs, "difference"), rs.getString("close_note"),
            rs.getInt("pay_count"));
    }

    private Optional<Session> find(long id) {
        return jdbc.sql(SELECT + " WHERE s.id = ?").param(id).query(CashSessionService::map).optional();
    }

    public Current current() {
        Session open = jdbc.sql(SELECT + " WHERE s.status = 'open'").query(CashSessionService::map).optional().orElse(null);
        Long last = jdbc.sql("SELECT counted_cash FROM cash_sessions WHERE status = 'closed' ORDER BY closed_at DESC, id DESC LIMIT 1")
            .query(BigDecimal.class).optional().map(BigDecimal::longValue).orElse(null);
        LocalDate today = Times.today();
        return new Current(open, last, outside(today.atStartOfDay(), today.plusDays(1).atStartOfDay()));
    }

    /** Tiền mặt thu lúc không có ca két nào mở (hóa đơn còn hiệu lực). */
    private long outside(LocalDateTime from, LocalDateTime to) {
        return jdbc.sql("""
                SELECT COALESCE(SUM(p.amount), 0) FROM payments p JOIN invoices i ON i.id = p.invoice_id
                WHERE p.method = 'cash' AND p.cash_session_id IS NULL AND i.status = 'paid' AND p.paid_at >= ? AND p.paid_at < ?
                """).params(from, to).query(BigDecimal.class).single().longValue();
    }

    public Detail get(String idText) {
        long id = Ids.parse(idText, "Không tìm thấy ca két");
        Session s = find(id).orElseThrow(() -> BusinessException.notFound("Không tìm thấy ca két"));
        List<CashPayment> pays = jdbc.sql("""
                SELECT i.id AS invoice_id, i.code, t.code AS table_code, p.amount, p.cash_given, p.paid_at, u.full_name, i.status,
                       IF(s.status = 'open', i.status = 'paid', p.cash_counted = 1) AS counted
                FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN orders o ON o.id = i.order_id
                JOIN dining_tables t ON t.id = o.table_id LEFT JOIN users u ON u.id = p.received_by
                JOIN cash_sessions s ON s.id = p.cash_session_id
                WHERE p.cash_session_id = ? AND p.method = 'cash' ORDER BY p.paid_at, p.id
                """).param(id)
            .query((rs, n) -> new CashPayment(Ids.str(rs.getLong("invoice_id")), rs.getString("code"), rs.getString("table_code"),
                money(rs, "amount"), money(rs, "cash_given"), Times.iso(Db.dateTime(rs, "paid_at")), rs.getString("full_name"),
                rs.getString("status"), rs.getBoolean("counted")))
            .list();
        return new Detail(s, pays);
    }

    /** Danh sách ca két theo ngày mở ca (tối đa 62 ngày), mới nhất trước. */
    public ListResponse list(String from, String to) {
        LocalDate f = Times.parseDate(from);
        LocalDate t = Times.parseDate(to);
        var v = new ValidationException.Collector();
        if (from != null && !from.isBlank() && f == null) v.add("from", "Ngày không hợp lệ");
        if (to != null && !to.isBlank() && t == null) v.add("to", "Ngày không hợp lệ");
        v.throwIfAny();
        if (f == null && t == null) f = t = Times.today();
        else if (f == null) f = t;
        else if (t == null) t = f;
        if (t.isBefore(f)) throw new ValidationException("to", "Đến ngày phải sau Từ ngày");
        if (ChronoUnit.DAYS.between(f, t) >= MAX_RANGE_DAYS) throw new ValidationException("to", "Khoảng ngày tối đa " + MAX_RANGE_DAYS + " ngày");
        LocalDateTime start = f.atStartOfDay();
        LocalDateTime end = t.plusDays(1).atStartOfDay();
        List<Session> items = jdbc.sql(SELECT + " WHERE s.opened_at >= ? AND s.opened_at < ? ORDER BY s.opened_at DESC, s.id DESC")
            .params(start, end).query(CashSessionService::map).list();
        long shortSum = 0;
        long overSum = 0;
        for (Session s : items) {
            if (s.difference() == null) continue;
            if (s.difference() < 0) shortSum += -s.difference();
            else overSum += s.difference();
        }
        return new ListResponse(items, items.size(), shortSum, overSum, outside(start, end));
    }

    /* ------------------------------------------------------------------ Mở ca */

    @Transactional
    public Session open(OpenInput in) {
        var v = new ValidationException.Collector();
        Long opening = in == null ? null : in.openingCash();
        String note = Vi.collapse(in == null ? null : in.note());
        if (opening == null) v.add("openingCash", "Nhập số tiền có sẵn trong két (không có thì nhập 0)");
        else if (opening < 0) v.add("openingCash", "Số tiền không được âm");
        else if (opening > MAX_CASH) v.add("openingCash", "Số tiền quá lớn, kiểm tra lại");
        if (note.length() > 300) v.add("note", "Ghi chú tối đa 300 ký tự");
        v.throwIfAny();
        // Kiểm "đang có ca mở" TRƯỚC khi kiểm PIN: nếu không, mở ca liên tục là cách dò PIN không giới hạn
        // (mỗi lần PIN đúng chỉ bị báo "đang có ca" — BUG-004).
        if (jdbc.sql("SELECT COUNT(*) FROM cash_sessions WHERE status = 'open'").query(Integer.class).single() > 0) {
            throw new BusinessException("Đang có ca két chưa kết. Kết ca đó trước khi mở ca mới.");
        }
        long user = invoices.receiver(in.cashierId(), in.cashierPin());
        LocalDateTime now = Times.now();
        String code = codes.document("KC", Times.today());
        try {
            jdbc.sql("""
                    INSERT INTO cash_sessions (code, status, opened_by, opened_at, opening_cash, open_note)
                    VALUES (?, 'open', ?, ?, ?, ?)
                    """).params(code, user, now, opening, note.isEmpty() ? null : note).update();
        } catch (DuplicateKeyException e) {
            throw new BusinessException("Đang có ca két chưa kết. Kết ca đó trước khi mở ca mới.");
        }
        long id = jdbc.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
        audit.log("cashier", "Mở ca két", code + " – tiền đầu ca " + InvoiceService.vnd(opening), "cash_sessions", id);
        live.publish(LiveEvents.CASHIER);
        return find(id).orElseThrow();
    }

    /* ------------------------------------------------------------------ Kết ca */

    @Transactional
    public Session close(String idText, CloseInput in) {
        long id = Ids.parse(idText, "Không tìm thấy ca két");
        var v = new ValidationException.Collector();
        Long counted = in == null ? null : in.countedCash();
        String note = Vi.collapse(in == null ? null : in.note());
        if (counted == null) v.add("countedCash", "Nhập số tiền đếm được trong két");
        else if (counted < 0) v.add("countedCash", "Số tiền không được âm");
        else if (counted > MAX_CASH) v.add("countedCash", "Số tiền quá lớn, kiểm tra lại");
        if (note.length() > 300) v.add("note", "Ghi chú tối đa 300 ký tự");
        v.throwIfAny();
        long user = invoices.receiver(in.cashierId(), in.cashierPin());
        // Khóa dòng ca két: khoản thu tiền mặt đang ghi dở (FOR SHARE) xong rồi mới chốt số.
        String status = jdbc.sql("SELECT status FROM cash_sessions WHERE id = ? FOR UPDATE").param(id).query(String.class)
            .optional().orElseThrow(() -> BusinessException.notFound("Không tìm thấy ca két"));
        if (!"open".equals(status)) throw new BusinessException("Ca két này đã kết rồi");
        Session s = find(id).orElseThrow();
        long diff = counted - s.expectedCash();
        if (diff != 0 && note.length() < 5) {
            throw new ValidationException("note", (diff < 0 ? "Két thiếu " : "Két thừa ") + InvoiceService.vnd(Math.abs(diff))
                + " — ghi lý do (ít nhất 5 ký tự)");
        }
        LocalDateTime now = Times.now();
        // Chốt từng khoản thu lúc kết ca (cột cash_counted). Từ 19/12/2026 hóa đơn đã thanh toán không hủy được nữa nên số này không đổi.
        jdbc.sql("""
                UPDATE payments p JOIN invoices i ON i.id = p.invoice_id SET p.cash_counted = (i.status = 'paid')
                WHERE p.cash_session_id = ? AND p.method = 'cash'
                """).param(id).update();
        jdbc.sql("""
                UPDATE cash_sessions SET status = 'closed', closed_by = ?, closed_at = ?, cash_sales = ?, expected_cash = ?,
                       counted_cash = ?, difference = ?, close_note = ?
                WHERE id = ?
                """).params(user, now, s.cashSales(), s.expectedCash(), counted, diff, note.isEmpty() ? null : note, id).update();
        String result = diff == 0 ? "khớp" : (diff < 0 ? "thiếu " : "thừa ") + InvoiceService.vnd(Math.abs(diff));
        audit.log("cashier", "Kết ca két", s.code() + " – phải có " + InvoiceService.vnd(s.expectedCash()) + ", đếm được "
            + InvoiceService.vnd(counted) + " (" + result + ")" + (note.isEmpty() ? "" : ": " + note), "cash_sessions", id);
        if (diff != 0) {
            String who = jdbc.sql("SELECT full_name FROM users WHERE id = ?").param(user).query(String.class).optional().orElse("");
            notifications.sendToRoles("cash_session", "Ca két " + s.code() + " " + result,
                who + " kết ca: phải có " + InvoiceService.vnd(s.expectedCash()) + ", đếm được " + InvoiceService.vnd(counted)
                    + ". Lý do: " + note, "cash_sessions", id, List.of("manager"));
        }
        live.publish(LiveEvents.CASHIER);
        return find(id).orElseThrow();
    }
}
