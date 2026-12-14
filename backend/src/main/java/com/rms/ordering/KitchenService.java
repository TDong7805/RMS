package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import com.rms.notification.NotificationService;
import com.rms.ordering.OrderCore.OrderView;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khu Bếp (UC-BEP-01..05): màn hình bếp, cập nhật tiến độ món, hủy món khi hết nguyên liệu, món tạm hết trong ngày.
 */
@Service
public class KitchenService {
    static final int UNDO_MINUTES = 30;
    static final int CHANGED_MINUTES = 10;
    static final Map<String, String> CANCEL_REASONS = Map.of(
        "out_of_stock", "Hết nguyên liệu", "bad_quality", "Nguyên liệu không đạt", "made_wrong", "Làm hỏng / làm sai", "other", "Khác");

    public record KItem(String id, String orderId, String orderCode, String tableId, String tableCode, String areaName,
                        int batchNo, String dishId, String dishName, String categoryId, String categoryName, int qty,
                        String note, String status, String createdAt, String startedAt, String completedAt,
                        String recalledAt, String cancelSource, String cancelledAt, String setName) {}

    /** changed: món khách / thu ngân vừa hủy (10 phút) để bếp thấy nhãn ĐÃ ĐỔI; avgMinutesToday: thời gian ra món TB hôm nay. */
    public record Queue(List<KItem> items, List<KItem> recent, List<KItem> changed, int pendingCount, int cookingCount,
                        int doneToday, int soldOutCount, Double avgMinutesToday, List<Category> categories) {}

    /** Danh mục món đang dùng — để mỗi màn hình bếp chọn danh mục mình phụ trách. */
    public record Category(String id, String name) {}

    public record SoldOutDish(String id, String name, String categoryName, boolean soldOut, String soldOutBy, int pendingCount) {}

    public record IdsInput(List<String> ids) {}

    public record CancelInput(String reason, String note, Boolean markSoldOut) {}

    public record SoldOutInput(Boolean soldOut) {}

    private final JdbcClient jdbc;
    private final OrderCore core;
    private final LiveEvents live;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final NotificationService notifications;
    private final com.rms.shift.DutyService duty;
    private final com.rms.warehouse.KitchenStock kitchenStock;

    public KitchenService(JdbcClient jdbc, OrderCore core, LiveEvents live, AuditService audit, CurrentUserService currentUser,
                          NotificationService notifications, com.rms.shift.DutyService duty,
                          com.rms.warehouse.KitchenStock kitchenStock) {
        this.kitchenStock = kitchenStock;
        this.jdbc = jdbc;
        this.core = core;
        this.live = live;
        this.audit = audit;
        this.currentUser = currentUser;
        this.notifications = notifications;
        this.duty = duty;
    }

    private static final String ITEM_SELECT = """
        SELECT oi.id, oi.order_id, o.code AS order_code, t.id AS table_id, t.code AS table_code, a.name AS area_name,
               oi.batch_no, oi.dish_id, oi.dish_name, c.id AS cat_id, c.name AS cat_name, oi.quantity, oi.note, oi.status,
               oi.created_at, oi.started_at, oi.completed_at, oi.recalled_at, oi.cancel_source, oi.cancelled_at, os.set_name
        FROM order_items oi
        LEFT JOIN order_sets os ON os.id = oi.order_set_id
        JOIN orders o ON o.id = oi.order_id
        JOIN dining_tables t ON t.id = o.table_id
        JOIN areas a ON a.id = t.area_id
        JOIN dishes d ON d.id = oi.dish_id
        JOIN dish_categories c ON c.id = d.category_id
        """;

    private static String iso(LocalDateTime t) {
        return t == null ? null : Times.iso(t);
    }

    private List<KItem> items(String where, Object... params) {
        return jdbc.sql(ITEM_SELECT + where).params(params)
            .query((rs, n) -> new KItem(Ids.str(rs.getLong("id")), Ids.str(rs.getLong("order_id")), rs.getString("order_code"),
                Ids.str(rs.getLong("table_id")), rs.getString("table_code"), rs.getString("area_name"), rs.getInt("batch_no"),
                Ids.str(rs.getLong("dish_id")), rs.getString("dish_name"), Ids.str(rs.getLong("cat_id")), rs.getString("cat_name"),
                rs.getInt("quantity"), Vi.trim(rs.getString("note")), rs.getString("status"), iso(Db.dateTime(rs, "created_at")),
                iso(Db.dateTime(rs, "started_at")), iso(Db.dateTime(rs, "completed_at")), iso(Db.dateTime(rs, "recalled_at")),
                rs.getString("cancel_source"), iso(Db.dateTime(rs, "cancelled_at")), rs.getString("set_name")))
            .list();
    }

    /**
     * UC-BEP-01: món Chờ / Đang chế biến (cũ nhất trước) + món đã xong đang chờ nhân viên phục vụ lấy ("Chờ lấy" —
     * bếp bấm "Đã lấy" khi món rời quầy; trong 30 phút đầu còn "Trả lại" được nếu bấm xong nhầm).
     */
    public Queue queue() {
        List<KItem> active = items("WHERE o.status = 'open' AND oi.status IN ('pending','cooking') ORDER BY oi.created_at, oi.id");
        List<KItem> recent = items("WHERE o.status = 'open' AND oi.status = 'done' ORDER BY oi.completed_at LIMIT 60");
        List<KItem> changed = items("""
            WHERE o.status = 'open' AND oi.status = 'cancelled' AND oi.cancel_source IN ('customer','cashier')
              AND oi.cancelled_at >= ? AND (oi.started_at IS NULL OR oi.cancel_stage IS NOT NULL) ORDER BY oi.cancelled_at DESC
            """, Times.now().minusMinutes(CHANGED_MINUTES));
        int pending = (int) active.stream().filter(i -> "pending".equals(i.status())).count();
        int doneToday = jdbc.sql("SELECT COUNT(*) FROM order_items WHERE completed_at >= ?").param(Times.today().atStartOfDay())
            .query(Integer.class).single();
        int soldOut = jdbc.sql("SELECT COUNT(*) FROM dishes WHERE status = 'selling' AND sold_out_date = ?").param(Times.today())
            .query(Integer.class).single();
        Double avg = jdbc.sql("SELECT AVG(TIMESTAMPDIFF(SECOND, created_at, completed_at)) / 60 FROM order_items WHERE completed_at >= ?")
            .param(Times.today().atStartOfDay()).query(Double.class).list().stream().filter(java.util.Objects::nonNull).findFirst().orElse(null);
        List<Category> cats = jdbc.sql("SELECT id, name FROM dish_categories WHERE is_active = 1 ORDER BY sort_order, name")
            .query((rs, n) -> new Category(Ids.str(rs.getLong("id")), rs.getString("name"))).list();
        return new Queue(active, recent, changed, pending, active.size() - pending, doneToday, soldOut,
            avg == null ? null : Math.round(avg * 10) / 10.0, cats);
    }

    public OrderView order(String orderIdText) {
        return core.order(Ids.parse(orderIdText, "Không tìm thấy đơn hàng"));
    }

    private record Row(long id, long tableId, String status, String orderStatus, String dishName, String tableCode,
                       long orderId, LocalDateTime completedAt) {}

    private List<Row> lock(List<String> idTexts) {
        if (idTexts == null || idTexts.isEmpty()) throw new ValidationException("ids", "Chưa chọn món");
        List<Row> out = new ArrayList<>();
        for (String text : new HashSet<>(idTexts)) {
            long id = Ids.parse(text, "Không tìm thấy món");
            out.add(jdbc.sql("""
                    SELECT oi.id, o.table_id, oi.status, o.status AS order_status, oi.dish_name, t.code, o.id AS order_id, oi.completed_at
                    FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN dining_tables t ON t.id = o.table_id
                    WHERE oi.id = ? FOR UPDATE
                    """).param(id)
                .query((rs, n) -> new Row(rs.getLong("id"), rs.getLong("table_id"), rs.getString("status"),
                    rs.getString("order_status"), rs.getString("dish_name"), rs.getString("code"), rs.getLong("order_id"),
                    Db.dateTime(rs, "completed_at")))
                .optional().orElseThrow(() -> BusinessException.notFound("Không tìm thấy món")));
        }
        return out;
    }

    private void publish(List<Row> rows) {
        Set<String> ch = new HashSet<>(List.of(LiveEvents.KITCHEN, LiveEvents.CASHIER));
        rows.forEach(r -> ch.add(LiveEvents.table(r.tableId())));
        live.publish(ch.toArray(String[]::new));
    }

    private long userId() {
        return currentUser.get().id();
    }

    /** UC-BEP-03: Chờ chế biến → Đang chế biến. Món đã hủy / đã chuyển trạng thái thì bỏ qua (máy khác vừa xử lý). */
    @Transactional
    public Queue start(IdsInput in) {
        List<Row> rows = lock(in.ids());
        if (rows.stream().anyMatch(r -> "cancelled".equals(r.status()))) {
            List<Row> pendingOnes = rows.stream().filter(r -> "pending".equals(r.status())).toList();
            if (pendingOnes.isEmpty()) throw new BusinessException("Món đã bị hủy");
        }
        LocalDateTime now = Times.now();
        for (Row r : rows) {
            if (!"pending".equals(r.status())) continue;
            jdbc.sql("UPDATE order_items SET status = 'cooking', started_at = ?, started_by = ? WHERE id = ?")
                .params(now, userId(), r.id()).update();
        }
        publish(rows);
        return queue();
    }

    /** UC-BEP-03: Đang chế biến → Đã xong (món Chờ chế biến bấm Hoàn thành thì ghi bắt đầu = hoàn thành). */
    @Transactional
    public Queue complete(IdsInput in) {
        List<Row> rows = lock(in.ids());
        if (rows.stream().allMatch(r -> "cancelled".equals(r.status()))) throw new BusinessException("Món đã bị hủy");
        LocalDateTime now = Times.now();
        for (Row r : rows) {
            if ("pending".equals(r.status())) {
                jdbc.sql("UPDATE order_items SET status = 'done', started_at = ?, started_by = ?, completed_at = ?, kitchen_user_id = ? WHERE id = ?")
                    .params(now, userId(), now, userId(), r.id()).update();
            } else if ("cooking".equals(r.status())) {
                jdbc.sql("UPDATE order_items SET status = 'done', completed_at = ?, kitchen_user_id = ? WHERE id = ?")
                    .params(now, userId(), r.id()).update();
            }
        }
        publish(rows);
        return queue();
    }

    /**
     * Nhân viên phục vụ lấy món ở quầy bếp → bếp bấm "Đã lấy": Đã xong → Đã mang ra (khách thấy ngay).
     * Bếp xác nhận lúc món rời quầy (thu ngân không thấy lúc món rời bếp).
     */
    @Transactional
    public Queue serve(IdsInput in) {
        List<Row> rows = lock(in.ids());
        LocalDateTime now = Times.now();
        int changed = 0;
        for (Row r : rows) {
            if (!"done".equals(r.status())) continue; // máy khác vừa xử lý / món đã hủy
            jdbc.sql("UPDATE order_items SET status = 'served', served_at = ?, served_by = ? WHERE id = ?")
                .params(now, userId(), r.id()).update();
            changed++;
        }
        if (changed == 0) throw new BusinessException("Món không ở trạng thái Đã xong");
        publish(rows);
        return queue();
    }

    /** Hoàn tác "Đã mang đi": màn bếp cho bấm trong 10 giây; máy chủ nhận tới 60 giây (trừ hao mạng chậm). */
    static final int UNSERVE_SECONDS = 60;

    /**
     * Hoàn tác "Đã mang đi" bấm nhầm: Đã mang ra → Đã xong (món quay lại cột Chờ mang ra). Chỉ món vừa mang đi
     * (trong {@link #UNSERVE_SECONDS} giây) và bàn chưa lập hóa đơn.
     */
    @Transactional
    public Queue unserve(IdsInput in) {
        if (in == null || in.ids() == null || in.ids().isEmpty()) throw new BusinessException("Chưa chọn món");
        // Khóa bàn trước món (cùng thứ tự với lập hóa đơn / thu tiền).
        in.ids().stream().map(x -> core.tableOfItem(Ids.parse(x, "Không tìm thấy món"))).distinct().sorted().forEach(core::lockTable);
        List<Row> rows = lock(in.ids());
        LocalDateTime limit = Times.now().minusSeconds(UNSERVE_SECONDS);
        int changed = 0;
        for (Row r : rows) {
            if (!"served".equals(r.status())) continue; // máy khác vừa xử lý
            if (core.isLocked(r.orderId())) {
                throw new BusinessException("Bàn " + r.tableCode() + " đã lập hóa đơn, không hoàn tác được");
            }
            int n = jdbc.sql("UPDATE order_items SET status = 'done', served_at = NULL, served_by = NULL WHERE id = ? AND served_at >= ?")
                .params(r.id(), limit).update();
            changed += n;
        }
        if (changed == 0) throw new BusinessException("Đã quá thời gian hoàn tác — món đã được mang ra");
        publish(rows);
        return queue();
    }

    /** Hoàn tác "Hoàn thành" bấm nhầm: trong 30 phút, món chưa được mang ra. */
    @Transactional
    public Queue undo(String idText) {
        // Khóa bàn trước món (cùng thứ tự với lập hóa đơn / thu tiền) để không lọt giữa lúc thu ngân lập hóa đơn.
        core.lockTable(core.tableOfItem(Ids.parse(idText, "Không tìm thấy món")));
        Row r = lock(List.of(idText)).get(0);
        // KT-01: món đã nằm trong hóa đơn chờ thanh toán thì không cho quay lại bếp (thu tiền xong món sẽ kẹt "Đang chế biến").
        if (core.isLocked(r.orderId())) {
            throw new BusinessException("Bàn " + r.tableCode() + " đã lập hóa đơn, không hoàn tác được. Nhờ thu ngân hủy hóa đơn trước nếu cần làm lại món.");
        }
        if (!"done".equals(r.status())) {
            throw new BusinessException("served".equals(r.status()) ? "Món đã được mang ra, không hoàn tác được" : "Món không ở trạng thái Đã xong");
        }
        if (r.completedAt() != null && r.completedAt().isBefore(Times.now().minusMinutes(UNDO_MINUTES))) {
            throw new BusinessException("Chỉ hoàn tác được trong " + UNDO_MINUTES + " phút sau khi hoàn thành");
        }
        jdbc.sql("UPDATE order_items SET status = 'cooking', completed_at = NULL, kitchen_user_id = NULL, recalled_at = ? WHERE id = ?")
            .params(Times.now(), r.id()).update();
        publish(List.of(r));
        return queue();
    }

    /**
     * UC-BEP-04: hủy món Chờ chế biến (hết nguyên liệu…), báo thu ngân; có thể đánh dấu món tạm hết.
     * V41: hủy được cả món Đang chế biến (làm hỏng, hết nguyên liệu giữa chừng…) — ghi "hủy sau khi làm", KHÔNG cộng lại kho.
     */
    @Transactional
    public Queue cancel(String idText, CancelInput in) {
        String reasonKey = Vi.trim(in.reason());
        String note = Vi.collapse(in.note());
        var v = new ValidationException.Collector();
        if (!CANCEL_REASONS.containsKey(reasonKey)) v.add("reason", "Vui lòng chọn lý do");
        if ("other".equals(reasonKey) && note.isEmpty()) v.add("note", "Vui lòng nhập lý do");
        if (note.length() > 200) v.add("note", "Lý do tối đa 200 ký tự");
        v.throwIfAny();
        // Khóa bàn trước món (cùng thứ tự với lập hóa đơn / thu tiền).
        core.lockTable(core.tableOfItem(Ids.parse(idText, "Không tìm thấy món")));
        Row r = lock(List.of(idText)).get(0);
        if ("cancelled".equals(r.status())) throw new BusinessException("Món đã bị hủy");
        boolean cooking = "cooking".equals(r.status());
        if (!"pending".equals(r.status()) && !cooking) {
            throw new BusinessException("Món đã xong, bếp không hủy được. Nhờ thu ngân hủy nếu khách không dùng.");
        }
        if (cooking && core.isLocked(r.orderId())) throw new BusinessException("Bàn " + r.tableCode() + " đã lập hóa đơn, không hủy món được");
        String reason = "other".equals(reasonKey) ? note : CANCEL_REASONS.get(reasonKey) + (note.isEmpty() ? "" : ": " + note);
        jdbc.sql("UPDATE order_items SET status = 'cancelled', cancel_source = 'kitchen', cancel_reason = ?, cancel_stage = ?, cancelled_by = ?, cancelled_at = ? WHERE id = ?")
            .params(reason, cooking ? "cooking" : null, userId(), Times.now(), r.id()).update();
        kitchenStock.restoreCancelled(r.orderId(), userId());
        if (Boolean.TRUE.equals(in.markSoldOut())) {
            jdbc.sql("UPDATE dishes d JOIN order_items oi ON oi.dish_id = d.id SET d.sold_out_date = ?, d.sold_out_by = ? WHERE oi.id = ?")
                .params(Times.today(), userId(), r.id()).update();
        }
        String title = "Bếp hủy món " + r.dishName() + " – bàn " + r.tableCode();
        notifications.sendToRoles("kitchen", title, reason, "orders", r.orderId(), List.of("cashier"));
        // Phục vụ đang vào ca ở khu của bàn cũng cần biết để báo khách (#4).
        long areaId = jdbc.sql("SELECT area_id FROM dining_tables WHERE id = ?").param(r.tableId()).query(Long.class).single();
        for (long w : duty.waitersFor(areaId, Times.now())) {
            notifications.sendToUser("kitchen", title, reason + " — báo lại cho khách", "orders", r.orderId(), w);
        }
        audit.log("kitchen", cooking ? "Hủy món đang làm" : "Hủy món", "Hủy " + r.dishName() + " – bàn " + r.tableCode()
            + (cooking ? " (đang chế biến, không cộng lại kho)" : "") + ": " + reason, "order_items", r.id());
        publish(List.of(r));
        return queue();
    }

    /* ------------------------------------------------------------------ UC-BEP-05: món tạm hết */

    public List<SoldOutDish> dishes() {
        return jdbc.sql("""
                SELECT d.id, d.name, c.name AS cat_name, (d.sold_out_date = ?) AS sold_out, u.full_name,
                       (SELECT COUNT(*) FROM order_items oi JOIN orders o ON o.id = oi.order_id
                         WHERE oi.dish_id = d.id AND oi.status = 'pending' AND o.status = 'open') AS pending
                FROM dishes d JOIN dish_categories c ON c.id = d.category_id LEFT JOIN users u ON u.id = d.sold_out_by
                WHERE d.status = 'selling'
                ORDER BY sold_out DESC, c.sort_order, d.name
                """).param(Times.today())
            .query((rs, n) -> new SoldOutDish(Ids.str(rs.getLong("id")), rs.getString("name"), rs.getString("cat_name"),
                rs.getBoolean("sold_out"), rs.getBoolean("sold_out") ? Vi.trim(rs.getString("full_name")) : null, rs.getInt("pending")))
            .list();
    }

    @Transactional
    public SoldOutDish setSoldOut(String dishIdText, SoldOutInput in) {
        long id = Ids.parse(dishIdText, "Không tìm thấy món");
        boolean soldOut = Boolean.TRUE.equals(in.soldOut());
        String name = jdbc.sql("SELECT name FROM dishes WHERE id = ? AND status = 'selling'").param(id).query(String.class).optional()
            .orElseThrow(() -> BusinessException.notFound("Món không còn đang bán"));
        if (soldOut) {
            jdbc.sql("UPDATE dishes SET sold_out_date = ?, sold_out_by = ? WHERE id = ?").params(Times.today(), userId(), id).update();
        } else {
            jdbc.sql("UPDATE dishes SET sold_out_date = NULL, sold_out_by = NULL WHERE id = ?").param(id).update();
        }
        audit.log("kitchen", soldOut ? "Đánh dấu món tạm hết" : "Bán lại món", (soldOut ? "Tạm hết: " : "Bán lại: ") + name, "dishes", id);
        // Trang đặt món của mọi bàn cần biết món tạm hết → báo các bàn đang có đơn mở.
        List<Long> tables = jdbc.sql("SELECT DISTINCT table_id FROM orders WHERE status = 'open'").query(Long.class).list();
        List<String> ch = new ArrayList<>(List.of(LiveEvents.KITCHEN, LiveEvents.CASHIER));
        tables.forEach(t -> ch.add(LiveEvents.table(t)));
        live.publish(ch.toArray(String[]::new));
        return dishes().stream().filter(d -> d.id().equals(Ids.str(id))).findFirst().orElseThrow();
    }
}
