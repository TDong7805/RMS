package com.rms.warehouse;

import com.rms.common.BusinessException;
import com.rms.common.ValidationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Bán món tự trừ kho (V35, cách B): món có công thức trừ nguyên liệu ở Bếp & quầy.
 *
 *  - Trừ lúc món xuống bếp: phục vụ xác nhận món khách gửi, hoặc lúc gửi với món nhân viên gọi hộ / khi tắt bước xác nhận.
 *  - Giữ chỗ: món khách gửi còn chờ xác nhận chưa trừ kho nhưng vẫn tính vào số "còn đặt được", để bàn khác không gọi vượt.
 *  - Hủy món trước khi bếp làm: cộng lại đúng lượng đã trừ, đọc từ sổ kho theo order_item_id.
 *    Hủy sau khi làm (V41, order_items.cancel_stage) thì KHÔNG cộng lại: nguyên liệu đã dùng là hao hụt.
 *  - Món chưa có công thức: không giới hạn, không trừ kho.
 *  - Khóa dòng nguyên liệu theo thứ tự id (SELECT … FOR UPDATE) để nhiều bàn gửi cùng lúc không vượt tồn, không kẹt khóa.
 */
@Component
public class KitchenStock {
    /** Một dòng muốn gọi: field = khóa lỗi trả về giỏ (vd. "items.2.qty"), qty = tổng phần của món ở dòng đó. */
    public record Want(String field, long dishId, String dishName, int qty) {}

    private record Use(long ingredientId, BigDecimal qty) {}

    private final JdbcClient jdbc;
    private final StockLedger ledger;

    public KitchenStock(JdbcClient jdbc, StockLedger ledger) {
        this.jdbc = jdbc;
        this.ledger = ledger;
    }

    /** Công thức của các món (null = mọi món): id món → [nguyên liệu, định lượng 1 phần], xếp theo id nguyên liệu. */
    private Map<Long, List<Use>> recipes(Collection<Long> dishIds) {
        Map<Long, List<Use>> out = new HashMap<>();
        if (dishIds != null && dishIds.isEmpty()) return out;
        String where = dishIds == null ? "" : " WHERE dish_id IN (:ids)";
        var q = jdbc.sql("SELECT dish_id, ingredient_id, quantity FROM dish_ingredients" + where + " ORDER BY dish_id, ingredient_id");
        if (dishIds != null) q = q.param("ids", dishIds);
        q.query((rs, n) -> out.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(new Use(rs.getLong(2), rs.getBigDecimal(3))))
            .list();
        return out;
    }

    /** Tồn tại bếp trừ phần đang giữ chỗ cho món chờ xác nhận. lock = khóa dòng nguyên liệu (theo thứ tự id). */
    private Map<Long, BigDecimal> available(Collection<Long> ingredientIds, boolean lock) {
        Map<Long, BigDecimal> out = new TreeMap<>();
        if (ingredientIds != null && ingredientIds.isEmpty()) return out;
        String where = ingredientIds == null ? "" : " WHERE id IN (:ids)";
        var q = jdbc.sql("SELECT id, kitchen_qty FROM ingredients" + where + " ORDER BY id" + (lock ? " FOR UPDATE" : ""));
        if (ingredientIds != null) q = q.param("ids", ingredientIds);
        q.query((rs, n) -> out.put(rs.getLong(1), rs.getBigDecimal(2))).list();
        jdbc.sql("""
                SELECT di.ingredient_id, SUM(di.quantity * oi.quantity)
                FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN dish_ingredients di ON di.dish_id = oi.dish_id
                WHERE oi.status = 'unconfirmed' AND o.status = 'open'
                GROUP BY di.ingredient_id
                """)
            .query((rs, n) -> Map.entry(rs.getLong(1), rs.getBigDecimal(2))).list()
            .forEach(e -> out.computeIfPresent(e.getKey(), (k, v) -> v.subtract(e.getValue())));
        return out;
    }

    private static long floor(BigDecimal have, BigDecimal per) {
        return have.signum() <= 0 ? 0 : have.divide(per, 0, RoundingMode.FLOOR).longValue();
    }

    /** Số phần còn đặt được của mọi món có công thức (món không có trong kết quả = không giới hạn). Dùng cho thực đơn. */
    public Map<Long, Integer> portions() {
        Map<Long, List<Use>> rec = recipes(null);
        Map<Long, BigDecimal> avail = available(null, false);
        Map<Long, Integer> out = new HashMap<>();
        rec.forEach((dish, uses) -> {
            long min = Long.MAX_VALUE;
            for (Use u : uses) min = Math.min(min, floor(avail.getOrDefault(u.ingredientId(), BigDecimal.ZERO), u.qty()));
            out.put(dish, (int) Math.min(min, 99_999));
        });
        return out;
    }

    /**
     * Chặn gọi quá số còn (máy chủ kiểm tra, mọi nơi gọi món). Khóa dòng nguyên liệu liên quan tới hết giao dịch.
     * Số còn của một món tính sau khi đã dành nguyên liệu cho các món khác cùng giỏ.
     * Lỗi: "Chỉ còn n phần <món>" (n = 0 → "<món> hiện đã hết") gắn vào dòng giỏ có món đó.
     */
    public void check(List<Want> wants) {
        Map<Long, List<Use>> rec = recipes(wants.stream().map(Want::dishId).distinct().toList());
        if (rec.isEmpty()) return;
        Map<Long, Integer> wantByDish = new LinkedHashMap<>();
        Map<Long, String> names = new HashMap<>();
        for (Want w : wants) {
            if (!rec.containsKey(w.dishId())) continue;
            wantByDish.merge(w.dishId(), w.qty(), Integer::sum);
            names.put(w.dishId(), w.dishName());
        }
        Map<Long, BigDecimal> totalNeed = new TreeMap<>();
        wantByDish.forEach((dish, qty) -> rec.get(dish).forEach(u ->
            totalNeed.merge(u.ingredientId(), u.qty().multiply(BigDecimal.valueOf(qty)), BigDecimal::add)));
        Map<Long, BigDecimal> avail = available(totalNeed.keySet(), true);

        Map<String, String> fields = new LinkedHashMap<>();
        List<String> messages = new ArrayList<>();
        wantByDish.forEach((dish, qty) -> {
            long left = Long.MAX_VALUE;
            for (Use u : rec.get(dish)) {
                BigDecimal mine = u.qty().multiply(BigDecimal.valueOf(qty));
                BigDecimal forOthers = totalNeed.get(u.ingredientId()).subtract(mine);
                left = Math.min(left, floor(avail.getOrDefault(u.ingredientId(), BigDecimal.ZERO).subtract(forOthers), u.qty()));
            }
            if (qty <= left) return;
            String msg = left == 0 ? names.get(dish) + " hiện đã hết" : "Chỉ còn " + left + " phần " + names.get(dish);
            messages.add(msg);
            wants.stream().filter(w -> w.dishId() == dish).forEach(w -> fields.putIfAbsent(w.field(), msg));
        });
        if (!messages.isEmpty()) {
            throw new ValidationException(fields, String.join(". ", messages) + ". Vui lòng giảm số lượng hoặc chọn món khác.");
        }
    }

    /**
     * Trừ kho cho các món vừa xuống bếp (bỏ qua món chưa có công thức hoặc đã trừ). Thiếu nguyên liệu ở Bếp & quầy
     * (vd. kho vừa hủy hàng hỏng ở bếp sau khi khách gửi) → báo lỗi, không trừ món nào.
     */
    public void deduct(Collection<Long> orderItemIds, Long userId) {
        if (orderItemIds.isEmpty()) return;
        record Item(long id, long dishId, String dishName, int qty, String orderCode, String tableCode) {}
        List<Item> items = jdbc.sql("""
                SELECT oi.id, oi.dish_id, oi.dish_name, oi.quantity, o.code AS order_code, t.code AS table_code
                FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN dining_tables t ON t.id = o.table_id
                WHERE oi.id IN (:ids)
                  AND NOT EXISTS (SELECT 1 FROM stock_transactions s WHERE s.order_item_id = oi.id AND s.move_type = 'sale')
                ORDER BY oi.id
                """).param("ids", orderItemIds)
            .query((rs, n) -> new Item(rs.getLong("id"), rs.getLong("dish_id"), rs.getString("dish_name"), rs.getInt("quantity"),
                rs.getString("order_code"), rs.getString("table_code")))
            .list();
        Map<Long, List<Use>> rec = recipes(items.stream().map(Item::dishId).distinct().toList());
        Map<Long, BigDecimal> need = new TreeMap<>();
        for (Item it : items) {
            for (Use u : rec.getOrDefault(it.dishId(), List.of())) {
                need.merge(u.ingredientId(), u.qty().multiply(BigDecimal.valueOf(it.qty())), BigDecimal::add);
            }
        }
        if (need.isEmpty()) return;
        record Ing(String name, String unit, BigDecimal kitchen) {}
        Map<Long, Ing> ings = new HashMap<>();
        jdbc.sql("SELECT id, name, unit, kitchen_qty FROM ingredients WHERE id IN (:ids) ORDER BY id FOR UPDATE")
            .param("ids", need.keySet())
            .query((rs, n) -> ings.put(rs.getLong(1), new Ing(rs.getString(2), rs.getString(3), rs.getBigDecimal(4)))).list();
        for (var e : need.entrySet()) {
            Ing g = ings.get(e.getKey());
            if (g.kitchen().compareTo(e.getValue()) < 0) {
                String dishes = items.stream()
                    .filter(it -> rec.getOrDefault(it.dishId(), List.of()).stream().anyMatch(u -> u.ingredientId() == e.getKey()))
                    .map(Item::dishName).distinct().reduce((a, b) -> a + ", " + b).orElse("");
                throw new BusinessException("Bếp & quầy không đủ " + g.name() + " cho " + dishes + " (cần "
                    + WarehouseFormat.qty(e.getValue()) + " " + g.unit() + ", còn " + WarehouseFormat.qty(g.kitchen()) + " " + g.unit()
                    + "). Hãy bỏ món này hoặc báo Kho chuyển thêm vào bếp.");
            }
        }
        for (Item it : items) {
            for (Use u : rec.getOrDefault(it.dishId(), List.of())) {
                BigDecimal q = u.qty().multiply(BigDecimal.valueOf(it.qty())).negate();
                ledger.record(u.ingredientId(), "sale", q, q, null, it.orderCode(),
                    "Bán món " + it.dishName() + " × " + it.qty() + " – bàn " + it.tableCode(), null, null, null, null, it.id(), userId);
            }
        }
    }

    /**
     * Cộng lại kho cho các món đã hủy của đơn mà trước đó đã trừ kho (gọi sau mọi thao tác hủy món / hủy đơn).
     * Bỏ qua món hủy sau khi bếp đã làm (cancel_stage có giá trị, V41).
     */
    public void restoreCancelled(long orderId, Long userId) {
        record Back(long itemId, long ingredientId, BigDecimal qty, String dishName, String orderCode) {}
        List<Back> rows = jdbc.sql("""
                SELECT s.order_item_id, s.ingredient_id, -SUM(s.kitchen_change) AS back_qty, oi.dish_name, o.code
                FROM stock_transactions s JOIN order_items oi ON oi.id = s.order_item_id JOIN orders o ON o.id = oi.order_id
                WHERE oi.order_id = ? AND oi.status = 'cancelled' AND oi.cancel_stage IS NULL AND s.move_type IN ('sale','sale_cancel')
                GROUP BY s.order_item_id, s.ingredient_id, oi.dish_name, o.code
                HAVING SUM(s.kitchen_change) < 0
                ORDER BY s.ingredient_id, s.order_item_id
                """).param(orderId)
            .query((rs, n) -> new Back(rs.getLong(1), rs.getLong(2), rs.getBigDecimal(3), rs.getString(4), rs.getString(5)))
            .list();
        for (Back b : rows) {
            ledger.record(b.ingredientId(), "sale_cancel", b.qty(), b.qty(), null, b.orderCode(), "Hủy món " + b.dishName(),
                null, null, null, null, b.itemId(), userId);
        }
    }
}
