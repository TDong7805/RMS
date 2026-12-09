/* =====================================================================
   DỮ LIỆU MẪU BỔ SUNG — 17 món MA040–MA056 (chỉ profile dev, KHÔNG dùng cho môi trường thật).

   Vì sao có file này: V3_1 được sửa thêm 17 món (vang chai, nước suối, 6 loại nước ngọt, danh mục "Gọi thêm")
   SAU KHI một số CSDL dev (vd. rms_db) đã chạy V3_1 bản cũ 39 món. Flyway không chạy lại file đã chạy, nên các
   CSDL đó thiếu món → nhóm "Nước ngọt có ga" 0 món, set thiếu món. File này bổ sung phần còn thiếu.

   Chỉ thêm khi còn thiếu (theo mã món / tên danh mục / cặp set–món), nên CSDL tạo mới từ đầu (đã đủ 56 món từ V3_1,
   V19_1) không đổi gì. Không đụng công thức món và dữ liệu Kho (nguyên liệu của các món này có thể chưa có).
   Ảnh món: SeedImageLoader tự gắn theo mã khi backend khởi động.
   ===================================================================== */

SET NAMES utf8mb4;
SET time_zone = '+07:00';

/* ---------------------------------------------------------------- Danh mục "Gọi thêm" (đứng trước "Món theo mùa") */
SET @seasonal_sort = (SELECT sort_order FROM dish_categories WHERE name = 'Món theo mùa');
SET @need_extra = (NOT EXISTS (SELECT 1 FROM dish_categories WHERE name = 'Gọi thêm'));
UPDATE dish_categories SET sort_order = sort_order + 1 WHERE @need_extra AND @seasonal_sort IS NOT NULL AND sort_order >= @seasonal_sort;
INSERT INTO dish_categories (name, is_active, sort_order)
SELECT 'Gọi thêm', 1, COALESCE(@seasonal_sort, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM dish_categories c2))
FROM DUAL WHERE @need_extra;

/* ---------------------------------------------------------------- Món (giống hệt V3_1) */
INSERT INTO dishes (code, name, category_id, price, description, ingredients_text, spicy_level, status, ai_enabled,
                    created_at, updated_at, status_updated_at)
SELECT x.code, x.name, c.id, x.price, NULLIF(x.descr, ''), NULLIF(x.ing, ''), x.spicy, x.status, x.status = 'selling',
       NOW() - INTERVAL x.days DAY, NOW() - INTERVAL x.h HOUR, NOW() - INTERVAL x.h HOUR
FROM (
  SELECT 'MA040' code, 'Vang đỏ Úc (chai 750ml)' name, 'Đồ uống' cat, 890000 price, 'Shiraz vùng Barossa, chai 750ml cho cả bàn.' descr, 'Vang đỏ Shiraz Úc, chai 750ml' ing, 0 spicy, 'selling' status, 90 days, 20 h UNION ALL
  SELECT 'MA041', 'Nước suối (chai 500ml)', 'Đồ uống', 25000, '', 'Nước khoáng đóng chai 500ml', 0, 'selling', 90, 22 UNION ALL
  SELECT 'MA042', 'Coca-Cola (lon 330ml)', 'Đồ uống', 35000, '', 'Nước ngọt có ga, lon 330ml', 0, 'selling', 90, 24 UNION ALL
  SELECT 'MA043', 'Coca-Cola Zero (lon 330ml)', 'Đồ uống', 35000, 'Không đường.', 'Nước ngọt có ga không đường, lon 330ml', 0, 'selling', 90, 26 UNION ALL
  SELECT 'MA044', 'Sprite (lon 330ml)', 'Đồ uống', 35000, 'Vị chanh.', 'Nước ngọt có ga vị chanh, lon 330ml', 0, 'selling', 90, 28 UNION ALL
  SELECT 'MA045', 'Fanta Cam (lon 330ml)', 'Đồ uống', 35000, '', 'Nước ngọt có ga vị cam, lon 330ml', 0, 'selling', 90, 30 UNION ALL
  SELECT 'MA046', 'Fanta Nho (lon 330ml)', 'Đồ uống', 35000, '', 'Nước ngọt có ga vị nho, lon 330ml', 0, 'selling', 90, 32 UNION ALL
  SELECT 'MA047', 'Sá xị Chương Dương (lon 330ml)', 'Đồ uống', 35000, 'Nước giải khát Việt Nam từ 1952.', 'Nước ngọt có ga vị xá xị, lon 330ml', 0, 'selling', 90, 34 UNION ALL
  SELECT 'MA048', 'Khoai tây nghiền bơ', 'Gọi thêm', 45000, 'Ăn kèm bít tết.', 'Khoai tây, bơ, sữa tươi, kem tươi', 0, 'selling', 90, 36 UNION ALL
  SELECT 'MA049', 'Salad trộn dầu giấm', 'Gọi thêm', 49000, 'Rau xanh, cà chua bi, dưa leo, sốt dầu giấm.', 'Xà lách, cà chua, dưa leo, hành tây, dầu ô liu, giấm', 0, 'selling', 90, 38 UNION ALL
  SELECT 'MA050', 'Bánh mì bơ tỏi (4 lát)', 'Gọi thêm', 35000, 'Ăn kèm bít tết, súp, bò kho.', 'Bánh mì baguette, bơ, tỏi, rau mùi tây', 0, 'selling', 90, 40 UNION ALL
  SELECT 'MA051', 'Sốt tiêu đen thêm', 'Gọi thêm', 25000, 'Thêm một chén sốt cho bít tết.', 'Sốt tiêu đen', 1, 'selling', 90, 42 UNION ALL
  SELECT 'MA052', 'Sốt nấm thêm', 'Gọi thêm', 25000, 'Thêm một chén sốt cho bít tết.', 'Sốt kem nấm', 0, 'selling', 90, 44 UNION ALL
  SELECT 'MA053', 'Sốt vang đỏ thêm', 'Gọi thêm', 25000, 'Thêm một chén sốt cho bít tết.', 'Sốt vang đỏ', 0, 'selling', 90, 46 UNION ALL
  SELECT 'MA054', 'Đĩa bò Úc nhúng thêm (150g)', 'Gọi thêm', 129000, 'Gọi thêm khi ăn lẩu.', 'Ba chỉ bò Úc thái mỏng 150g', 0, 'selling', 90, 48 UNION ALL
  SELECT 'MA055', 'Đĩa rau nấm thêm', 'Gọi thêm', 59000, 'Gọi thêm khi ăn lẩu.', 'Nấm kim châm, nấm đùi gà, cải thảo, rau muống, cải ngọt', 0, 'selling', 90, 50 UNION ALL
  SELECT 'MA056', 'Bún tươi thêm', 'Gọi thêm', 15000, 'Gọi thêm khi ăn lẩu, bún bò.', 'Bún tươi', 0, 'selling', 90, 52
) x
JOIN dish_categories c ON c.name = x.cat
WHERE NOT EXISTS (SELECT 1 FROM dishes d WHERE d.code = x.code);

INSERT IGNORE INTO dish_allergens (dish_id, allergen_id)
SELECT d.id, a.id FROM dishes d JOIN allergens a ON
     (d.code = 'MA048' AND a.name IN ('Sữa'))
  OR (d.code = 'MA050' AND a.name IN ('Gluten (lúa mì)','Sữa'))
  OR (d.code = 'MA052' AND a.name IN ('Sữa'));

INSERT IGNORE INTO dish_ai_tags (dish_id, tag_id)
SELECT d.id, t.id FROM dishes d JOIN ai_tags t ON d.code = 'MA045' AND t.name = 'Trẻ em thích';

/* ---------------------------------------------------------------- Gắn nhóm (giống V19_1), chỉ món chưa có nhóm */
UPDATE dishes d JOIN (
  SELECT 'MA040' code, 'Vang đỏ Úc' grp, 'Chai 750ml' label UNION ALL
  SELECT 'MA042', 'Nước ngọt có ga', 'Coca-Cola' UNION ALL
  SELECT 'MA043', 'Nước ngọt có ga', 'Coca-Cola Zero' UNION ALL
  SELECT 'MA044', 'Nước ngọt có ga', 'Sprite' UNION ALL
  SELECT 'MA045', 'Nước ngọt có ga', 'Fanta Cam' UNION ALL
  SELECT 'MA046', 'Nước ngọt có ga', 'Fanta Nho' UNION ALL
  SELECT 'MA047', 'Nước ngọt có ga', 'Sá xị Chương Dương'
) x ON x.code = d.code
JOIN dish_groups g ON g.name = x.grp
SET d.group_id = g.id, d.variant_label = x.label
WHERE d.group_id IS NULL;

/* ---------------------------------------------------------------- Món còn thiếu trong set (giống V19_1) */
INSERT INTO combo_items (combo_id, dish_id, quantity, allow_variant, sort_order)
SELECT cb.id, d.id, x.qty, x.variant, x.ord
FROM (
  SELECT 'Set Steak cho 2 người' cb, 'MA048' dc, 1 qty, 0 variant, 4 ord UNION ALL
  SELECT 'Set Steak cho 2 người', 'MA049', 1, 0, 5 UNION ALL
  SELECT 'Set Tomahawk chia sẻ', 'MA048', 2, 0, 2 UNION ALL
  SELECT 'Set Tomahawk chia sẻ', 'MA049', 1, 0, 3 UNION ALL
  SELECT 'Set Tomahawk chia sẻ', 'MA050', 1, 0, 4 UNION ALL
  SELECT 'Set Tomahawk chia sẻ', 'MA040', 1, 0, 5 UNION ALL
  SELECT 'Set Lẩu nhóm 4 người', 'MA054', 2, 0, 4 UNION ALL
  SELECT 'Set Lẩu nhóm 4 người', 'MA055', 1, 0, 5 UNION ALL
  SELECT 'Set Lẩu nhóm 4 người', 'MA042', 4, 1, 6
) x
JOIN combos cb ON cb.name = x.cb
JOIN dishes d ON d.code = x.dc
WHERE NOT EXISTS (SELECT 1 FROM combo_items ci WHERE ci.combo_id = cb.id AND ci.dish_id = d.id);
