package com.rms.ordering;

import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * #13 — Quản lý xem món đã hủy (chỉ xem):
 * GET /api/quan-ly/mon-huy?from=yyyy-MM-dd&to=yyyy-MM-dd   mặc định 7 ngày gần nhất, tối đa 62 ngày
 * Mỗi dòng: giờ hủy, bàn, đơn, món, số lượng, tiền món, ai hủy (khách / thu ngân / bếp / phục vụ), lý do.
 * V41: stage = hủy lúc bếp đang làm / đã xong (null = trước khi làm); wasteCost = giá vốn nguyên liệu đã trừ kho của món
 * hủy sau khi làm (hao hụt). Tổng: số món và tiền món hủy sau khi làm, tổng giá vốn hao hụt.
 * (/api/** chỉ dành cho Quản lý — SecurityConfig.)
 */
@RestController
public class CancelledItemsController {
    public record Row(String id, String cancelledAt, String tableCode, String orderId, String orderCode, String dishName,
                      int quantity, long amount, String source, String reason, String cancelledBy, String stage, long wasteCost) {}

    public record Result(List<Row> items, int count, long totalAmount, int afterStartCount, long afterStartAmount, long wasteCost) {}

    private final JdbcClient jdbc;

    public CancelledItemsController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/quan-ly/mon-huy")
    public Result list(@RequestParam(defaultValue = "") String from, @RequestParam(defaultValue = "") String to) {
        LocalDate toDate = Vi.blank(to) ? Times.today() : Times.parseDate(to);
        LocalDate fromDate = Vi.blank(from) ? (toDate == null ? null : toDate.minusDays(6)) : Times.parseDate(from);
        if (fromDate == null || toDate == null) throw new ValidationException("from", "Ngày không hợp lệ");
        if (fromDate.isAfter(toDate)) throw new ValidationException("to", "Đến ngày phải sau Từ ngày");
        if (fromDate.plusDays(62).isBefore(toDate)) throw new ValidationException("to", "Khoảng ngày tối đa 62 ngày");
        List<Row> rows = jdbc.sql("""
                SELECT oi.id, oi.cancelled_at, t.code AS table_code, o.id AS order_id, o.code AS order_code, oi.dish_name,
                       oi.quantity, oi.quantity * oi.unit_price AS amount, oi.cancel_source, oi.cancel_reason, u.full_name, oi.cancel_stage,
                       (SELECT COALESCE(SUM(-s.quantity_change * s.unit_cost), 0) FROM stock_transactions s
                        WHERE s.order_item_id = oi.id AND s.move_type = 'sale') AS waste_cost
                FROM order_items oi
                JOIN orders o ON o.id = oi.order_id
                JOIN dining_tables t ON t.id = o.table_id
                LEFT JOIN users u ON u.id = oi.cancelled_by
                WHERE oi.status = 'cancelled' AND oi.cancelled_at >= ? AND oi.cancelled_at < ?
                ORDER BY oi.cancelled_at DESC, oi.id DESC
                LIMIT 1000
                """).params(fromDate.atStartOfDay(), toDate.plusDays(1).atStartOfDay())
            .query((rs, n) -> {
                BigDecimal amount = rs.getBigDecimal("amount");
                return new Row(Ids.str(rs.getLong("id")), Times.iso(Db.dateTime(rs, "cancelled_at")), rs.getString("table_code"),
                    Ids.str(rs.getLong("order_id")), rs.getString("order_code"), rs.getString("dish_name"), rs.getInt("quantity"),
                    amount == null ? 0 : amount.longValue(), rs.getString("cancel_source"), Vi.trim(rs.getString("cancel_reason")),
                    Vi.trim(rs.getString("full_name")), rs.getString("cancel_stage"),
                    rs.getString("cancel_stage") == null ? 0 : rs.getBigDecimal("waste_cost").setScale(0, java.math.RoundingMode.HALF_UP).longValue());
            })
            .list();
        List<Row> after = rows.stream().filter(r -> r.stage() != null).toList();
        return new Result(rows, rows.size(), rows.stream().mapToLong(Row::amount).sum(), after.size(),
            after.stream().mapToLong(Row::amount).sum(), after.stream().mapToLong(Row::wasteCost).sum());
    }
}
