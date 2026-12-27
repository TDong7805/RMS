package com.rms.reservation;
import com.rms.common.Db;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Ids;
import com.rms.common.Paged;
import com.rms.common.Times;
import com.rms.common.Vi;
import com.rms.ordering.LiveEvents;
import com.rms.reservation.ReservationRules.Candidate;
import com.rms.reservation.ReservationRules.Original;
import com.rms.reservation.ReservationRules.Valid;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Đặt bàn: Quản lý tra cứu toàn bộ lịch sử, xem chi tiết, chỉnh sửa, đổi trạng thái; Thu ngân (B6, 26/11/2026) nhận lịch
 * qua điện thoại / tại quầy (create), xem lịch trong ngày trên màn POS (day), sửa, hủy, đánh dấu không đến.
 * Lịch từ website do PublicReservationService tạo — mọi nơi dùng chung ReservationRules.validate.
 */
@Service
public class ReservationService {
    static final int PAGE_SIZE = 10;
    private static final Map<String, String> STATUS_LABEL = Map.of(
        "pending", "Chờ xác nhận", "confirmed", "Đã xác nhận", "seated", "Đã đến",
        "completed", "Hoàn tất", "cancelled", "Đã hủy", "no_show", "Không đến");

    public record Reservation(String id, String code, String customerName, String phone, int guests, String dateTime,
                              String areaId, String tableId, String note, String status, String source,
                              String createdAt, String updatedAt) {}

    /**
     * pending: lịch chờ xác nhận từ hôm nay trở đi (việc thu ngân còn phải gọi).
     * overdue: lịch đã qua ngày mà vẫn "chờ xác nhận" (chưa ai đóng), tách riêng để không đếm lẫn.
     */
    public record Summary(int today, int pending, int guestsToday, int overdue) {}

    /** Một lịch trong ngày cho màn POS thu ngân (kèm tên khu, mã bàn). */
    public record DayReservation(String id, String code, String customerName, String phone, int guests, String dateTime,
                                 String areaId, String areaName, String tableId, String tableCode, String note, String status,
                                 String source) {}

    private final JdbcClient jdbc;
    private final ReservationRules rules;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final LiveEvents live;

    public ReservationService(JdbcClient jdbc, ReservationRules rules, AuditService audit, CurrentUserService currentUser,
                              LiveEvents live) {
        this.live = live;
        this.jdbc = jdbc;
        this.rules = rules;
        this.audit = audit;
        this.currentUser = currentUser;
    }

    /** Mã lịch đặt kế tiếp (DB-1002, DB-1003…) — dùng chung cho website và thu ngân. */
    public String nextCode() {
        jdbc.sql("INSERT INTO doc_sequences (seq_key, last_no) VALUES ('DB', 1001) ON DUPLICATE KEY UPDATE last_no = last_no + 1")
            .update();
        int n = jdbc.sql("SELECT last_no FROM doc_sequences WHERE seq_key = 'DB'").query(Integer.class).single();
        return "DB-" + n;
    }

    /** Thu ngân thêm lịch đặt (khách gọi điện / đến quầy) — xác nhận luôn. source: phone | walk_in. */
    @Transactional
    public Reservation create(Candidate input, String source) {
        String src = "walk_in".equals(source) ? "walk_in" : "phone";
        Valid v = rules.validate(input, null);
        String code = nextCode();
        jdbc.sql("""
                INSERT INTO reservations (code, customer_name, phone, guests, reserved_at, duration_minutes, area_id, table_id,
                                          note, status, source, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)
                """)
            .params(code, v.customerName(), v.phone(), v.guests(), v.start(), v.durationMinutes(), v.areaId(), v.tableId(),
                v.note().isEmpty() ? null : v.note(), src, currentUser.get().id())
            .update();
        long id = jdbc.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
        audit.log("reservation", "Thêm đặt bàn", code + ": " + v.customerName() + " · " + v.guests() + " khách · "
            + Times.hhmm(v.start().toLocalTime()) + (src.equals("phone") ? " (điện thoại)" : " (tại quầy)"), "reservations", id);
        live.publish(LiveEvents.CASHIER); // sơ đồ / lịch hôm nay của thu ngân, việc của phục vụ, trang Lịch đặt bàn
        return get(Ids.str(id));
    }

    /** Lịch đặt của một ngày (giờ sớm nhất trước) cho màn POS — kể cả đã đến / hủy / không đến để thu ngân tra lại. */
    public List<DayReservation> day(LocalDate day) {
        return jdbc.sql(DAY_SELECT + " WHERE r.reserved_at >= ? AND r.reserved_at < ? ORDER BY r.reserved_at, r.id")
            .params(day.atStartOfDay(), day.plusDays(1).atStartOfDay())
            .query(ReservationService::mapDay)
            .list();
    }

    /** Một lịch (cùng dạng với lịch trong ngày) — thu ngân bấm thông báo "Lịch đặt bàn mới" thì mở thẳng lịch này. */
    public DayReservation dayItem(String idStr) {
        long id = Ids.parse(idStr, "Không tìm thấy lịch đặt");
        return jdbc.sql(DAY_SELECT + " WHERE r.id = ?").param(id).query(ReservationService::mapDay).optional()
            .orElseThrow(() -> BusinessException.notFound("Không tìm thấy lịch đặt"));
    }

    private static final String DAY_SELECT = """
        SELECT r.id, r.code, r.customer_name, r.phone, r.guests, r.reserved_at, r.area_id, a.name AS area_name, r.table_id,
               t.code AS table_code, r.note, r.status, r.source
        FROM reservations r JOIN areas a ON a.id = r.area_id LEFT JOIN dining_tables t ON t.id = r.table_id
        """;

    private static DayReservation mapDay(ResultSet rs, int n) throws SQLException {
        return new DayReservation(Ids.str(rs.getLong("id")), rs.getString("code"), rs.getString("customer_name"),
            rs.getString("phone"), rs.getInt("guests"), Times.iso(Db.dateTime(rs, "reserved_at")), Ids.str(rs.getLong("area_id")),
            rs.getString("area_name"), Ids.str(rs.getObject("table_id", Long.class)), rs.getString("table_code"),
            rs.getString("note") == null ? "" : rs.getString("note"), rs.getString("status"), rs.getString("source"));
    }

    private static final String SELECT = """
        SELECT id, code, customer_name, phone, guests, reserved_at, area_id, table_id, note, status, source,
               created_at, updated_at
        FROM reservations
        """;

    private static Reservation map(ResultSet rs, int n) throws SQLException {
        return new Reservation(
            Ids.str(rs.getLong("id")), rs.getString("code"), rs.getString("customer_name"), rs.getString("phone"),
            rs.getInt("guests"), Times.iso(Db.dateTime(rs, "reserved_at")),
            Ids.str(rs.getLong("area_id")), Ids.str(rs.getObject("table_id", Long.class)),
            rs.getString("note") == null ? "" : rs.getString("note"), rs.getString("status"), rs.getString("source"),
            Times.iso(Db.dateTime(rs, "created_at")),
            Times.iso(Db.dateTime(rs, "updated_at")));
    }

    /**
     * scope: all (mới nhất trước, như cũ) · upcoming (từ đầu hôm nay trở đi, sớm nhất trước, để trang chia nhóm theo ngày)
     * · past (trước hôm nay, gần nhất trước). Khi có lọc theo ngày cụ thể thì bỏ qua scope.
     */
    public Paged<Reservation> list(String keyword, String date, String areaId, String status, String scope, int page) {
        StringBuilder sql = new StringBuilder(SELECT).append(" WHERE 1=1");
        List<Object> params = new ArrayList<>();
        if (!"all".equals(status) && !status.isBlank()) {
            sql.append(" AND status = ?");
            params.add(status);
        }
        Long area = Ids.parseOrNull(areaId);
        if (area != null) {
            sql.append(" AND area_id = ?");
            params.add(area);
        }
        LocalDate day = Times.parseDate(date);
        LocalDateTime todayStart = Times.today().atStartOfDay();
        boolean upcoming = day == null && "upcoming".equals(scope);
        if (day != null) {
            sql.append(" AND reserved_at >= ? AND reserved_at < ?");
            params.add(day.atStartOfDay());
            params.add(day.plusDays(1).atStartOfDay());
        } else if (upcoming) {
            sql.append(" AND reserved_at >= ?");
            params.add(todayStart);
        } else if ("past".equals(scope)) {
            sql.append(" AND reserved_at < ?");
            params.add(todayStart);
        }
        // Sắp tới hoặc xem một ngày: sớm trước (đọc như lịch); còn lại: mới nhất trước.
        sql.append(upcoming || day != null ? " ORDER BY reserved_at, id" : " ORDER BY reserved_at DESC, id DESC");

        String k = Vi.trim(keyword);
        String digits = k.replaceAll("\\D", "");
        List<Reservation> rows = jdbc.sql(sql.toString()).params(params).query(ReservationService::map).list().stream()
            .filter(r -> k.isEmpty() || Vi.matches(r.customerName(), k) || Vi.matches(r.code(), k)
                || (digits.length() >= 3 && r.phone().contains(digits)))
            .toList();
        return Paged.of(rows, page, PAGE_SIZE);
    }

    public Reservation get(String idStr) {
        long id = Ids.parse(idStr, "Nội dung này không còn tồn tại");
        return jdbc.sql(SELECT + " WHERE id = ?").param(id).query(ReservationService::map).optional()
            .orElseThrow(() -> BusinessException.notFound("Nội dung này không còn tồn tại"));
    }

    @Transactional
    public Reservation update(String idStr, Candidate input) {
        Reservation original = get(idStr);
        if (!ReservationRules.ACTIVE.contains(original.status()))
            throw new BusinessException("Lịch đặt ở trạng thái \"" + STATUS_LABEL.get(original.status()) + "\" không thể chỉnh sửa");
        long id = Long.parseLong(original.id());
        LocalDateTime origStart = Times.fromIso(original.dateTime());
        Valid v = rules.validate(input, new Original(id, origStart, original.guests(),
            Long.parseLong(original.areaId()), Ids.parseOrNull(original.tableId())));

        boolean timeChanged = !v.start().equals(origStart);
        jdbc.sql("""
                UPDATE reservations SET customer_name = ?, phone = ?, guests = ?, reserved_at = ?, area_id = ?,
                  table_id = ?, note = ?, duration_minutes = IF(?, ?, duration_minutes)
                WHERE id = ?
                """)
            .params(v.customerName(), v.phone(), v.guests(), v.start(), v.areaId(), v.tableId(),
                v.note().isEmpty() ? null : v.note(), timeChanged, v.durationMinutes(), id)
            .update();

        Reservation updated = get(idStr);
        List<String> changes = new ArrayList<>();
        if (original.guests() != updated.guests()) changes.add("số khách " + original.guests() + " → " + updated.guests());
        if (!original.dateTime().equals(updated.dateTime())) changes.add("đổi thời gian");
        if (!java.util.Objects.equals(original.tableId(), updated.tableId()) || !original.areaId().equals(updated.areaId()))
            changes.add("đổi bàn/khu vực");
        if (!original.customerName().equals(updated.customerName()) || !original.phone().equals(updated.phone()))
            changes.add("thông tin khách");
        if (!original.note().equals(updated.note())) changes.add("ghi chú");
        audit.log("reservation", "Cập nhật đặt bàn",
            updated.code() + ": " + (changes.isEmpty() ? "không đổi nội dung" : String.join(", ", changes)), "reservations", id);
        live.publish(LiveEvents.CASHIER);
        return updated;
    }

    @Transactional
    public Reservation setStatus(String idStr, String status) {
        Reservation original = get(idStr);
        if (status == null || !ReservationRules.NEXT_STATUS.get(original.status()).contains(status))
            throw new BusinessException("Không thể chuyển sang trạng thái này", HttpStatus.CONFLICT);
        long id = Long.parseLong(original.id());
        jdbc.sql("UPDATE reservations SET status = ? WHERE id = ?").params(status, id).update();
        audit.log("reservation", "Đổi trạng thái đặt bàn",
            original.code() + ": " + STATUS_LABEL.get(original.status()) + " → " + STATUS_LABEL.get(status), "reservations", id);
        live.publish(LiveEvents.CASHIER);
        return get(idStr);
    }

    public Summary summary() {
        LocalDate today = Times.today();
        return jdbc.sql("""
                SELECT
                  COALESCE(SUM(reserved_at >= ? AND reserved_at < ? AND status IN ('pending','confirmed','seated')), 0) AS today,
                  COALESCE(SUM(status = 'pending' AND reserved_at >= ?), 0) AS pending,
                  COALESCE(SUM(status = 'pending' AND reserved_at < ?), 0) AS overdue,
                  COALESCE(SUM(CASE WHEN reserved_at >= ? AND reserved_at < ? AND status IN ('pending','confirmed','seated')
                                    THEN guests ELSE 0 END), 0) AS guests_today
                FROM reservations
                """)
            .params(today.atStartOfDay(), today.plusDays(1).atStartOfDay(), today.atStartOfDay(), today.atStartOfDay(),
                today.atStartOfDay(), today.plusDays(1).atStartOfDay())
            .query((rs, n) -> new Summary(rs.getInt("today"), rs.getInt("pending"), rs.getInt("guests_today"), rs.getInt("overdue")))
            .single();
    }
}
