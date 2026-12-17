package com.rms.warehouse;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Paged;
import com.rms.common.SystemSettings;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * UC-KHO-20 (tạo phiếu xuất) và UC-KHO-21 (lịch sử xuất kho).
 * Phiếu xuất không sửa, không xóa; giá trị xuất = SL × giá vốn lúc xuất; xuất không đổi giá vốn.
 * #9: phiếu xuất HỦY được (không xóa) — xem cancel(): trả tồn, tính lại giá vốn, ghi ai / lúc nào / vì sao.
 * Xuất được nguyên liệu đã ngừng sử dụng (còn tồn). Xuất hủy bắt buộc ghi chú, tính vào "Hao hụt" của Dashboard.
 * V35 (bán món trừ kho, 2 nơi giữ hàng): lý do "transfer" = chuyển Kho chính → Bếp & quầy, "return" = Bếp trả về kho
 * (tổng tồn không đổi); phiếu hủy (hư hỏng / hết hạn / khác) chọn nơi trừ hàng (location main / kitchen).
 * Lý do "kitchen" (xuất cho bếp, trừ hẳn tồn) chỉ còn ở phiếu cũ, không lập mới.
 */
@Service
public class IssueService {
    static final int PAGE_SIZE = IngredientService.PAGE_SIZE;
    /** Lý do được lập mới; "kitchen" chỉ còn ở phiếu cũ (lọc danh sách vẫn nhận). */
    static final Set<String> REASONS = Set.of("transfer", "return", "damaged", "expired", "other");
    static final Set<String> WASTE = Set.of("damaged", "expired", "other");
    static final Set<String> LOCATIONS = Set.of("main", "kitchen");
    private static final Map<String, String> MOVE = Map.of("kitchen", "issue_kitchen", "damaged", "issue_waste",
        "expired", "issue_waste", "other", "issue_other", "transfer", "transfer_in", "return", "transfer_out");
    private static final Map<String, String> LABEL = Map.of("kitchen", "Xuất cho bếp", "damaged", "Hủy – hư hỏng",
        "expired", "Hủy – hết hạn", "other", "Khác", "transfer", "Chuyển vào bếp", "return", "Bếp trả về kho");
    private static final Map<String, String> PLACE = Map.of("main", "Kho chính", "kitchen", "Bếp & quầy");
    private static final String NOT_FOUND = "Không tìm thấy phiếu xuất";

    public record IssueRow(String id, String code, String at, String reason, String location, String receiver, int itemCount,
                           double value, String by, String itemNames, String status) {}

    public record IssuePage(List<IssueRow> items, int total, int page, int pageCount, double totalValue) {}

    public record IssueLine(String id, String ingredientId, String ingredientCode, String ingredientName, String unit,
                            double qty, Double unitCost, double value) {}

    public record IssueDetail(String id, String code, String at, String reason, String location, String receiver, String note,
                              double value,
                              String by, String status, String cancelReason, String cancelledBy, String cancelledAt,
                              boolean canCancel, String cannotCancelReason, List<IssueLine> lines) {}

    public record CancelInput(String reason) {}

    static final String CANCEL_HOURS_KEY = "warehouse.issue_cancel_hours";

    public record Employee(String id, String fullName, String role) {}

    public record LineInput(String ingredientId, BigDecimal qty) {}

    public record IssueInput(String reason, String location, String receiverId, String note, List<LineInput> lines) {}

    /** Phần thay đổi [tổng, tại bếp] khi XUẤT một lượng qty theo lý do / nơi của phiếu (hủy phiếu thì đảo dấu). */
    static BigDecimal[] change(String reason, String location, BigDecimal qty) {
        return switch (reason) {
            case "transfer" -> new BigDecimal[] {BigDecimal.ZERO, qty};
            case "return" -> new BigDecimal[] {BigDecimal.ZERO, qty.negate()};
            default -> new BigDecimal[] {qty.negate(), "kitchen".equals(location) ? qty.negate() : BigDecimal.ZERO};
        };
    }

    /** Nơi bị lấy hàng ra khi xuất: chuyển vào bếp lấy ở Kho chính, trả về kho lấy ở bếp, phiếu hủy theo ô chọn nơi. */
    static String source(String reason, String location) {
        return switch (reason) {
            case "transfer" -> "main";
            case "return" -> "kitchen";
            default -> "kitchen".equals(location) ? "kitchen" : "main";
        };
    }

    private final JdbcClient jdbc;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final WarehouseCodes codes;
    private final StockLedger ledger;
    private final SystemSettings settings;

    public IssueService(JdbcClient jdbc, AuditService audit, CurrentUserService currentUser, WarehouseCodes codes,
                        StockLedger ledger, SystemSettings settings) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.currentUser = currentUser;
        this.codes = codes;
        this.ledger = ledger;
        this.settings = settings;
    }

    /** Nhân viên đang hoạt động (chọn người nhận khi xuất cho bếp). */
    public List<Employee> employees() {
        return jdbc.sql("""
                SELECT u.id, u.full_name, r.code FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.deleted_at IS NULL AND u.status = 'active' ORDER BY (r.code = 'kitchen') DESC, u.full_name
                """)
            .query((rs, n) -> new Employee(Ids.str(rs.getLong("id")), rs.getString("full_name"), rs.getString("code")))
            .list();
    }

    @Transactional
    public IssueDetail create(IssueInput in) {
        var v = new ValidationException.Collector();
        String reason = Vi.trim(in.reason());
        String note = Vi.trim(in.note());
        if (!REASONS.contains(reason)) v.add("reason", "Vui lòng chọn lý do xuất");
        else if (note.isEmpty() && WASTE.contains(reason)) {
            v.add("note", "other".equals(reason) ? "Vui lòng nhập ghi chú" : "Vui lòng nhập ghi chú cho phiếu xuất hủy");
        }
        String location = WASTE.contains(reason) ? Vi.trim(in.location()) : null;
        if (location != null && !LOCATIONS.contains(location)) v.add("location", "Vui lòng chọn nơi hủy hàng");
        String from = source(reason, location);
        if (note.length() > 500) v.add("note", "Ghi chú tối đa 500 ký tự");
        Long receiverId = "transfer".equals(reason) ? Ids.parseOrNull(in.receiverId()) : null;
        if (receiverId != null) {
            boolean ok = jdbc.sql("SELECT COUNT(*) FROM users WHERE id = ? AND deleted_at IS NULL AND status = 'active'")
                .param(receiverId).query(Integer.class).single() > 0;
            if (!ok) v.add("receiverId", "Người nhận không còn hoạt động");
        }
        List<LineInput> inputs = com.rms.common.Lists.rows(in.lines(), "lines");
        if (inputs.isEmpty()) v.add("lines", "Phiếu xuất cần ít nhất một nguyên liệu");
        record Line(long ingredientId, String name, BigDecimal qty) {}
        List<Line> lines = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        for (int i = 0; i < inputs.size(); i++) {
            LineInput l = inputs.get(i);
            String key = "lines." + i + ".";
            Long ingId = Ids.parseOrNull(l.ingredientId());
            var ing = ingId == null ? null : jdbc.sql("SELECT name, unit, stock_qty, kitchen_qty FROM ingredients WHERE id = ? FOR UPDATE")
                .param(ingId)
                .query((rs, n) -> new Object[] {rs.getString("name"), rs.getString("unit"),
                    "kitchen".equals(from) ? rs.getBigDecimal("kitchen_qty") : rs.getBigDecimal("stock_qty").subtract(rs.getBigDecimal("kitchen_qty"))})
                .optional().orElse(null);
            if (ing == null) {
                v.add(key + "ingredientId", "Vui lòng chọn nguyên liệu");
                continue;
            }
            if (!seen.add(ingId)) v.add(key + "ingredientId", "Nguyên liệu bị chọn trùng");
            BigDecimal qty = l.qty();
            if (qty == null || qty.signum() <= 0 || !WarehouseFormat.validQty(qty)) {
                v.add(key + "qty", "Số lượng phải lớn hơn 0");
                continue;
            }
            BigDecimal onHand = (BigDecimal) ing[2];
            if (qty.compareTo(onHand) > 0) {
                v.add(key + "qty", PLACE.get(from) + " chỉ còn " + WarehouseFormat.qty(onHand) + " " + ing[1]);
                continue;
            }
            lines.add(new Line(ingId, (String) ing[0], qty));
        }
        v.throwIfAny();

        String code = codes.document("PX", Times.today());
        jdbc.sql("INSERT INTO stock_issues (code, reason, location, receiver_id, note, created_by) VALUES (?, ?, ?, ?, ?, ?)")
            .params(code, reason, location, receiverId, note.isEmpty() ? null : note, currentUser.get().id()).update();
        long issueId = jdbc.sql("SELECT LAST_INSERT_ID()").query(Long.class).single();
        BigDecimal total = BigDecimal.ZERO;
        for (Line l : lines) {
            BigDecimal cost = ledger.qtyAndCost(l.ingredientId())[1];
            BigDecimal value = cost == null ? BigDecimal.ZERO : PurchaseMath.money(l.qty().multiply(cost));
            total = total.add(value);
            jdbc.sql("INSERT INTO stock_issue_items (issue_id, ingredient_id, qty, unit_cost, value) VALUES (?, ?, ?, ?, ?)")
                .params(issueId, l.ingredientId(), l.qty(), cost, value).update();
            BigDecimal[] ch = change(reason, location, l.qty());
            ledger.record(l.ingredientId(), MOVE.get(reason), ch[0], ch[1], null, code,
                label(reason, location) + (note.isEmpty() ? "" : ": " + note), null, null, issueId, null, null, currentUser.get().id());
        }
        jdbc.sql("UPDATE stock_issues SET total_value = ? WHERE id = ?").params(total, issueId).update();
        audit.log("warehouse", "Xuất kho", "Xuất kho " + code + " (" + label(reason, location) + "), " + lines.size()
            + " nguyên liệu, " + WarehouseFormat.money(total), "stock_issues", issueId);
        return detail(Ids.str(issueId));
    }

    /** Nhãn lý do kèm nơi với phiếu hủy ("Hủy – hư hỏng (Bếp & quầy)"). */
    static String label(String reason, String location) {
        return LABEL.get(reason) + (location == null ? "" : " (" + PLACE.get(location) + ")");
    }

    private record Head(long id, String code, LocalDateTime at, String reason, String location, String receiver, String note, BigDecimal value,
                        String by, int itemCount, String itemNames, Long createdById, String status, String cancelReason,
                        String cancelledBy, LocalDateTime cancelledAt) {}

    private List<Head> heads(String where, Object... params) {
        return jdbc.sql("""
                SELECT i.*, ru.full_name AS receiver_name, u.full_name AS by_name, cu.full_name AS cancelled_name,
                       (SELECT COUNT(*) FROM stock_issue_items x WHERE x.issue_id = i.id) AS item_count,
                       (SELECT GROUP_CONCAT(g.name SEPARATOR '|') FROM stock_issue_items x JOIN ingredients g ON g.id = x.ingredient_id
                         WHERE x.issue_id = i.id) AS item_names
                FROM stock_issues i LEFT JOIN users ru ON ru.id = i.receiver_id LEFT JOIN users u ON u.id = i.created_by
                LEFT JOIN users cu ON cu.id = i.cancelled_by
                %s ORDER BY i.created_at DESC, i.id DESC
                """.formatted(where))
            .params(params)
            .query((rs, n) -> new Head(rs.getLong("id"), rs.getString("code"), Db.dateTime(rs, "created_at"), rs.getString("reason"),
                rs.getString("location"), Vi.trim(rs.getString("receiver_name")), Vi.trim(rs.getString("note")), rs.getBigDecimal("total_value"),
                Vi.trim(rs.getString("by_name")), rs.getInt("item_count"), Vi.trim(rs.getString("item_names")),
                rs.getObject("created_by") == null ? null : rs.getLong("created_by"), rs.getString("status"),
                Vi.trim(rs.getString("cancel_reason")), Vi.trim(rs.getString("cancelled_name")), Db.dateTime(rs, "cancelled_at")))
            .list();
    }

    public IssuePage list(String keyword, String reason, String from, String to, int page) {
        LocalDate today = Times.today();
        LocalDate fromDate = Vi.blank(from) ? today.minusDays(29) : Times.dateParam(from, "from");
        LocalDate toDate = Vi.blank(to) ? today : Times.dateParam(to, "to");
        if (fromDate.isAfter(toDate)) throw new ValidationException("to", "Khoảng thời gian không hợp lệ");
        if (ChronoUnit.DAYS.between(fromDate, toDate) >= ReceiptService.MAX_RANGE_DAYS) {
            throw new ValidationException("to", "Khoảng thời gian tối đa 366 ngày");
        }
        String k = Vi.trim(keyword);
        List<IssueRow> rows = heads("WHERE i.created_at >= ? AND i.created_at < ?", fromDate.atStartOfDay(), toDate.plusDays(1).atStartOfDay())
            .stream()
            .filter(h -> Vi.blank(reason) || "all".equals(reason) || h.reason().equals(reason))
            .filter(h -> k.isEmpty() || Vi.matches(h.code(), k) || Vi.matches(h.itemNames(), k))
            .map(h -> new IssueRow(Ids.str(h.id()), h.code(), Times.iso(h.at()), h.reason(), h.location(), h.receiver(), h.itemCount(),
                h.value().doubleValue(), h.by(), h.itemNames().replace("|", ", "), h.status()))
            .toList();
        double total = rows.stream().filter(r -> "posted".equals(r.status())).mapToDouble(IssueRow::value).sum();
        Paged<IssueRow> p = Paged.of(rows, page, PAGE_SIZE);
        return new IssuePage(p.items(), p.total(), p.page(), p.pageCount(), total);
    }

    public IssueDetail detail(String idText) {
        long id = Ids.parse(idText, NOT_FOUND);
        Head h = heads("WHERE i.id = ?", id).stream().findFirst().orElseThrow(() -> BusinessException.notFound(NOT_FOUND));
        List<IssueLine> lines = jdbc.sql("""
                SELECT x.*, g.code, g.name, g.unit FROM stock_issue_items x JOIN ingredients g ON g.id = x.ingredient_id
                WHERE x.issue_id = ? ORDER BY x.id
                """).param(id)
            .query((rs, n) -> new IssueLine(Ids.str(rs.getLong("id")), Ids.str(rs.getLong("ingredient_id")), rs.getString("code"),
                rs.getString("name"), rs.getString("unit"), rs.getBigDecimal("qty").doubleValue(),
                rs.getBigDecimal("unit_cost") == null ? null : rs.getBigDecimal("unit_cost").doubleValue(),
                rs.getBigDecimal("value").doubleValue()))
            .list();
        String blocker = "posted".equals(h.status()) ? cancelBlocker(h) : "Phiếu xuất đã được hủy";
        return new IssueDetail(Ids.str(h.id()), h.code(), Times.iso(h.at()), h.reason(), h.location(), h.receiver(), h.note(),
            h.value().doubleValue(), h.by(), h.status(), h.cancelReason().isEmpty() ? null : h.cancelReason(),
            h.cancelledBy().isEmpty() ? null : h.cancelledBy(), h.cancelledAt() == null ? null : Times.iso(h.cancelledAt()),
            blocker == null, blocker, lines);
    }

    /* ------------------------------------------------------------------ #9: hủy phiếu xuất */

    private record CancelLine(long ingredientId, String name, String unit, BigDecimal qty, BigDecimal unitCost) {}

    private List<CancelLine> cancelLines(long issueId) {
        return jdbc.sql("""
                SELECT x.ingredient_id, g.name, g.unit, x.qty, x.unit_cost FROM stock_issue_items x
                JOIN ingredients g ON g.id = x.ingredient_id WHERE x.issue_id = ? ORDER BY x.id
                """).param(issueId)
            .query((rs, n) -> new CancelLine(rs.getLong("ingredient_id"), rs.getString("name"), rs.getString("unit"),
                rs.getBigDecimal("qty"), rs.getBigDecimal("unit_cost")))
            .list();
    }

    /**
     * Lý do không hủy được (null = hủy được), trừ điều kiện "có lý do":
     *  - Quyền: Quản lý hủy mọi lúc; thủ kho chỉ hủy phiếu DO MÌNH LẬP, trong {@value #CANCEL_HOURS_KEY} giờ (mặc định 24).
     *  - Chốt kỳ: nguyên liệu của phiếu đã được kiểm kê (phiếu kiểm kê duyệt / khớp sổ từ lúc xuất trở đi — cùng giây cũng tính,
     *    vì DATETIME chỉ lưu tới giây) → không hủy, sửa sai bằng kiểm kê.
     *  - Đang kiểm kê: nguyên liệu nằm trong phiếu kiểm kê chưa duyệt (nháp / chờ duyệt / bị từ chối) → hủy sẽ làm lệch
     *    "tồn sổ sách" đã ghi trong phiếu kiểm kê đó.
     */
    private String cancelBlocker(Head h) {
        var me = currentUser.get();
        if (!"manager".equals(me.role())) {
            if (h.createdById() == null || h.createdById() != me.id()) {
                return "Chỉ người lập phiếu hoặc Quản lý được hủy phiếu xuất này";
            }
            int hours = Math.max(0, settings.integer(CANCEL_HOURS_KEY, 24));
            if (h.at().plusHours(hours).isBefore(Times.now())) {
                return "Đã quá " + hours + " giờ kể từ lúc xuất — chỉ Quản lý được hủy phiếu này";
            }
        }
        String checked = jdbc.sql("""
                SELECT CONCAT(g.name, ' (', s.code, ')') FROM stocktake_items si JOIN stocktakes s ON s.id = si.stocktake_id
                JOIN ingredients g ON g.id = si.ingredient_id
                WHERE s.status IN ('approved','matched') AND COALESCE(s.approved_at, s.submitted_at) >= ?
                  AND si.ingredient_id IN (SELECT x.ingredient_id FROM stock_issue_items x WHERE x.issue_id = ?)
                ORDER BY COALESCE(s.approved_at, s.submitted_at) LIMIT 1
                """).params(h.at(), h.id()).query(String.class).optional().orElse(null);
        if (checked != null) {
            return "Không thể hủy: " + checked + " đã được kiểm kê sau phiếu này (đã chốt kỳ). Hãy điều chỉnh qua kiểm kê.";
        }
        String counting = jdbc.sql("""
                SELECT CONCAT(g.name, ' (', s.code, ')') FROM stocktake_items si JOIN stocktakes s ON s.id = si.stocktake_id
                JOIN ingredients g ON g.id = si.ingredient_id
                WHERE s.status IN ('draft','pending','rejected')
                  AND si.ingredient_id IN (SELECT x.ingredient_id FROM stock_issue_items x WHERE x.issue_id = ?)
                ORDER BY s.id LIMIT 1
                """).param(h.id()).query(String.class).optional().orElse(null);
        if (counting != null) {
            return "Không thể hủy: " + counting + " đang trong phiếu kiểm kê chưa duyệt. Duyệt hoặc hủy phiếu kiểm kê trước.";
        }
        // Hủy phiếu chuyển lấy hàng lại từ nơi đã nhận (chuyển vào bếp → lấy ở bếp; bếp trả về → lấy ở Kho chính).
        if ("transfer".equals(h.reason()) || "return".equals(h.reason())) {
            String back = "transfer".equals(h.reason()) ? "kitchen" : "main";
            for (CancelLine l : cancelLines(h.id())) {
                BigDecimal have = jdbc.sql("SELECT IF(? = 'kitchen', kitchen_qty, stock_qty - kitchen_qty) FROM ingredients WHERE id = ?")
                    .params(back, l.ingredientId()).query(BigDecimal.class).single();
                if (have.compareTo(l.qty()) < 0) {
                    return "Không thể hủy: " + PLACE.get(back) + " chỉ còn " + WarehouseFormat.qty(have) + " " + l.unit() + " "
                        + l.name() + " (phiếu chuyển " + WarehouseFormat.qty(l.qty()) + " " + l.unit() + ").";
                }
            }
        }
        return null;
    }

    @Transactional
    public IssueDetail cancel(String idText, CancelInput in) {
        long id = Ids.parse(idText, NOT_FOUND);
        String reason = Vi.trim(in == null ? null : in.reason());
        if (reason.length() < 5) throw new ValidationException("reason", "Vui lòng nhập lý do hủy (ít nhất 5 ký tự)");
        if (reason.length() > 300) throw new ValidationException("reason", "Lý do tối đa 300 ký tự");
        boolean exists = jdbc.sql("SELECT id FROM stock_issues WHERE id = ? FOR UPDATE").param(id).query(Long.class).optional().isPresent();
        if (!exists) throw BusinessException.notFound(NOT_FOUND);
        Head h = heads("WHERE i.id = ?", id).get(0);
        if (!"posted".equals(h.status())) throw new BusinessException("Phiếu xuất đã được hủy");
        String blocker = cancelBlocker(h);
        if (blocker != null) throw new BusinessException(blocker);

        List<CancelLine> lines = cancelLines(id);
        for (CancelLine l : lines) {
            // Trả tồn theo giá vốn lúc xuất; sổ kho tính lại giá vốn bình quân.
            BigDecimal[] ch = change(h.reason(), h.location(), l.qty());
            ledger.record(l.ingredientId(), "issue_cancel", ch[0].negate(), ch[1].negate(), l.unitCost(), h.code(),
                "Hủy phiếu xuất " + h.code() + ": " + reason, null, null, id, null, null, currentUser.get().id());
        }
        jdbc.sql("UPDATE stock_issues SET status = 'cancelled', cancel_reason = ?, cancelled_by = ?, cancelled_at = ? WHERE id = ?")
            .params(reason, currentUser.get().id(), Times.now(), id).update();
        audit.log("warehouse", "Hủy phiếu xuất", "Hủy " + h.code() + " (" + label(h.reason(), h.location()) + ", " + lines.size()
            + " nguyên liệu, " + WarehouseFormat.money(h.value()) + "): " + reason, "stock_issues", id);
        return detail(Ids.str(id));
    }
}
