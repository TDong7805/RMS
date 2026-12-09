package com.rms.storage;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * CHỈ MÔI TRƯỜNG DEV — gắn ảnh mẫu cho món ăn và ảnh bìa trang đặt món từ thư mục trong repo
 * ({@code backend/database/seed-images}, xem README ở đó). Ảnh tải lên thật nằm ở thư mục uploads (không đưa lên git),
 * nên ảnh mẫu được để trong repo và chép vào kho ảnh khi backend khởi động — cả nhóm kéo code về là có ảnh.
 *
 * Quy tắc:
 *  - Món được gắn ảnh khi chưa có ảnh; đã gắn rồi thì ghi nhớ trong system_settings ("dev.seed_images") để không gắn lại
 *    sau khi Quản lý xóa / đổi ảnh. Xóa CSDL tạo lại thì gắn lại từ đầu.
 *  - Ảnh danh mục: {@code danh-muc/danh-sach.csv} (tên file,tên danh mục) — cùng quy tắc như ảnh món.
 *  - Ảnh nhóm món: {@code nhom/danh-sach.csv} (tên file,tên nhóm); ảnh set: {@code set/danh-sach.csv} (tên file,tên set).
 *  - Ảnh đã gắn mà file trong uploads bị mất (vd. xóa thư mục uploads) thì gắn lại từ ảnh mẫu.
 *  - Ảnh mẫu được thay bằng bộ mới (món, danh mục, nhóm, set): mỗi lần gắn, ghi nhớ dấu vân tay file mẫu + khóa ảnh đã chép
 *    ("dev.seed_image_versions"). Lần khởi động sau, file mẫu đổi mà mục vẫn dùng đúng ảnh đã chép thì tự thay ảnh mới
 *    và xóa ảnh cũ; Quản lý đã đổi ảnh khác (khóa khác) thì không đụng.
 *  - CSDL gắn ảnh từ trước khi có ghi nhớ trên: ảnh do bộ này gắn (có trong "dev.seed_images") và chưa ai sửa mục đó
 *    qua giao diện (không có nhật ký "Cập nhật …") thì được chép lại một lần theo ảnh mẫu hiện tại.
 *  - Ảnh được thu nhỏ / làm sạch như ảnh tải lên (không giới hạn 2 MB vì là ảnh do nhóm chọn sẵn).
 */
@Component
@Profile("dev")
public class SeedImageLoader implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(SeedImageLoader.class);
    private static final String SETTING = "dev.seed_images";
    private static final String VERSIONS = "dev.seed_image_versions";
    private static final List<String> EXTS = List.of("jpg", "jpeg", "png", "webp");

    private final JdbcClient jdbc;
    private final StorageService storage;
    private final String configuredDir;
    /** mark → "dấu vân tay file mẫu@khóa ảnh đã chép" (đọc lúc chạy, ghi lại cuối lượt). */
    private final Map<String, String> versions = new LinkedHashMap<>();
    private int replaced;

    public SeedImageLoader(JdbcClient jdbc, StorageService storage, @Value("${rms.seed-images.dir:}") String configuredDir) {
        this.jdbc = jdbc;
        this.storage = storage;
        this.configuredDir = configuredDir;
    }

    @Override
    public void run(ApplicationArguments args) {
        Optional<Path> dir = locate();
        if (dir.isEmpty()) {
            log.info("Không thấy thư mục ảnh mẫu (database/seed-images) — bỏ qua gắn ảnh mẫu.");
            return;
        }
        try {
            Set<String> applied = readApplied();
            versions.clear();
            versions.putAll(readVersions());
            replaced = 0;
            int dishes = applyDishes(dir.get(), applied);
            int cats = applyCategories(dir.get(), applied);
            int groups = applyNamed(dir.get(), applied, "nhom", "dish_groups", "groups", "grp");
            int sets = applyNamed(dir.get(), applied, "set", "combos", "sets", "set");
            int cover = applyCover(dir.get(), applied);
            int web = applyWebsite(dir.get(), applied);
            saveApplied(applied);
            saveSetting(VERSIONS, String.join(";", versions.entrySet().stream().map(e -> e.getKey() + "=" + e.getValue()).toList()),
                "Chỉ môi trường dev: dấu vân tay ảnh mẫu đã chép (để tự thay khi đổi bộ ảnh mẫu)");
            if (replaced > 0) log.info("Đã thay {} ảnh theo bộ ảnh mẫu mới", replaced);
            if (dishes + cats + groups + sets + cover + web > 0)
                log.info("Đã gắn {} ảnh món, {} ảnh danh mục, {} ảnh nhóm món, {} ảnh set, {} ảnh bìa và {} ảnh website từ {}",
                    dishes, cats, groups, sets, cover, web, dir.get());
        } catch (RuntimeException | IOException e) {
            // Ảnh mẫu chỉ để demo: lỗi không được làm backend dừng.
            log.warn("Không gắn được ảnh mẫu: {}", e.toString(), e);
        }
    }

    private Optional<Path> locate() {
        List<Path> candidates = new ArrayList<>();
        if (!configuredDir.isBlank()) candidates.add(Path.of(configuredDir));
        candidates.add(Path.of("database", "seed-images"));
        candidates.add(Path.of("backend", "database", "seed-images"));
        return candidates.stream().filter(Files::isDirectory).findFirst();
    }

    /** danh-sach.csv: mã món,tên file ảnh (không đuôi),tên món. */
    private int applyDishes(Path dir, Set<String> applied) throws IOException {
        Path list = dir.resolve("mon").resolve("danh-sach.csv");
        if (!Files.exists(list)) return 0;
        int count = 0;
        for (String line : Files.readAllLines(list, StandardCharsets.UTF_8)) {
            String[] cols = line.split(",", 3);
            if (cols.length < 2 || !cols[0].trim().matches("MA\\d{3,}")) continue;
            String code = cols[0].trim();
            Optional<Path> file = imageFile(dir.resolve("mon"), cols[1].trim());
            if (file.isEmpty()) continue;
            var current = jdbc.sql("SELECT id, image_url FROM dishes WHERE code = ?").param(code)
                .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).list();
            if (current.isEmpty()) continue; // món không có trong CSDL
            String key = current.get(0)[1];
            if (!shouldApply(code, key, file.get(), applied, "dishes", current.get(0)[0], "Cập nhật món ăn")) continue;
            String newKey = save("dishes", file.get());
            jdbc.sql("UPDATE dishes SET image_url = ? WHERE code = ?").params(newKey, code).update();
            remember(code, key, newKey, file.get(), applied);
            count++;
        }
        return count;
    }

    /**
     * danh-muc/danh-sach.csv: tên file ảnh (không đuôi),tên danh mục — tên danh mục để cuối vì có thể chứa dấu phẩy
     * ("Cơm, mì & burger"). Ghi nhớ dạng "cat<id>".
     */
    private int applyCategories(Path dir, Set<String> applied) throws IOException {
        Path list = dir.resolve("danh-muc").resolve("danh-sach.csv");
        if (!Files.exists(list)) return 0;
        int count = 0;
        for (String line : Files.readAllLines(list, StandardCharsets.UTF_8)) {
            String[] cols = line.replace("﻿", "").split(",", 2);
            if (cols.length < 2 || cols[0].isBlank() || cols[0].trim().equalsIgnoreCase("ten_file_anh")) continue;
            Optional<Path> file = imageFile(dir.resolve("danh-muc"), cols[0].trim());
            if (file.isEmpty()) continue;
            var row = jdbc.sql("SELECT id, image_url FROM dish_categories WHERE name = ?").param(cols[1].trim())
                .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).list();
            if (row.isEmpty()) continue;
            String key = row.get(0)[1];
            String mark = "cat" + row.get(0)[0];
            if (!shouldApply(mark, key, file.get(), applied, "dish_categories", row.get(0)[0], "Cập nhật danh mục")) continue;
            String newKey = save("categories", file.get());
            jdbc.sql("UPDATE dish_categories SET image_url = ? WHERE id = ?").params(newKey, row.get(0)[0]).update();
            remember(mark, key, newKey, file.get(), applied);
            count++;
        }
        return count;
    }

    /**
     * Ảnh theo tên (nhóm món, set): {@code <thư mục>/danh-sach.csv} gồm "tên file ảnh,tên". Bảng phải có cột id, name,
     * image_url. Ghi nhớ dạng "<tiền tố><id>" như ảnh danh mục.
     */
    private int applyNamed(Path dir, Set<String> applied, String folder, String table, String storeFolder, String prefix)
            throws IOException {
        Path list = dir.resolve(folder).resolve("danh-sach.csv");
        if (!Files.exists(list)) return 0;
        int count = 0;
        for (String line : Files.readAllLines(list, StandardCharsets.UTF_8)) {
            String[] cols = line.replace("﻿", "").split(",", 2);
            if (cols.length < 2 || cols[0].isBlank() || cols[0].trim().startsWith("ten_file")) continue;
            Optional<Path> file = imageFile(dir.resolve(folder), cols[0].trim());
            if (file.isEmpty()) continue;
            var row = jdbc.sql("SELECT id, image_url FROM " + table + " WHERE name = ?").param(cols[1].trim())
                .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).list();
            if (row.isEmpty()) continue;
            String key = row.get(0)[1];
            String mark = prefix + row.get(0)[0];
            String editAction = "combos".equals(table) ? "Cập nhật set" : "Cập nhật nhóm món";
            if (!shouldApply(mark, key, file.get(), applied, table, row.get(0)[0], editAction)) continue;
            String newKey = save(storeFolder, file.get());
            jdbc.sql("UPDATE " + table + " SET image_url = ? WHERE id = ?").params(newKey, row.get(0)[0]).update();
            remember(mark, key, newKey, file.get(), applied);
            count++;
        }
        return count;
    }

    private int applyCover(Path dir, Set<String> applied) throws IOException {
        Optional<Path> file = imageFile(dir, "anh-bia");
        if (file.isEmpty()) return 0;
        // list() có thể chứa null (chưa có ảnh bìa) — không dùng stream().findFirst() vì nó báo lỗi với phần tử null.
        List<String> keys = jdbc.sql("SELECT cover_image_url FROM restaurant_info WHERE id = 1").query((rs, n) -> rs.getString(1)).list();
        String key = keys.isEmpty() ? null : keys.get(0);
        boolean missingFile = key != null && storage.read(key) == null;
        boolean fresh = key == null && !applied.contains("cover");
        if (!fresh && !missingFile) return 0;
        jdbc.sql("UPDATE restaurant_info SET cover_image_url = ? WHERE id = 1").param(save("restaurant", file.get())).update();
        applied.add("cover");
        return 1;
    }

    /**
     * Ảnh trang chủ website: {@code website/danh-sach.csv} gồm "tên file ảnh,mục,chú thích". Mục:
     * hero | about | reserve | chef (cột ảnh của website_content), signature:N / experience:N (mục thứ N của
     * website_features theo thứ tự), gallery (thêm vào album, chú thích = cột 3). Ảnh toàn khổ giữ tới 2400px.
     */
    private int applyWebsite(Path dir, Set<String> applied) throws IOException {
        Path folder = dir.resolve("website");
        Path list = folder.resolve("danh-sach.csv");
        if (!Files.exists(list)) return 0;
        int count = 0;
        for (String line : Files.readAllLines(list, StandardCharsets.UTF_8)) {
            String[] cols = line.replace("﻿", "").split(",", 3);
            if (cols.length < 2 || cols[0].isBlank() || cols[0].trim().startsWith("ten_file")) continue;
            Optional<Path> file = imageFile(folder, cols[0].trim());
            if (file.isEmpty()) continue;
            String slot = cols[1].trim();
            String caption = cols.length > 2 ? cols[2].trim() : "";
            String column = switch (slot) {
                case "hero" -> "hero_image_url";
                case "about" -> "about_image_url";
                case "reserve" -> "reserve_image_url";
                case "chef" -> "chef_image_url";
                default -> null;
            };
            if (column != null) {
                String key = jdbc.sql("SELECT " + column + " FROM website_content WHERE id = 1").query((rs, n) -> rs.getString(1))
                    .list().stream().filter(x -> x != null).findFirst().orElse(null);
                if (!needs(key, "web-" + slot, applied)) continue;
                jdbc.sql("UPDATE website_content SET " + column + " = ? WHERE id = 1").param(saveWide("website", file.get())).update();
                applied.add("web-" + slot);
                count++;
            } else if (slot.matches("(signature|experience):\\d+")) {
                String[] p = slot.split(":");
                var rows = jdbc.sql("SELECT id, image_url FROM website_features WHERE kind = ? ORDER BY sort_order, id LIMIT 1 OFFSET ?")
                    .params(p[0], Integer.parseInt(p[1]) - 1)
                    .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).list();
                if (rows.isEmpty()) continue;
                String mark = "wf" + rows.get(0)[0];
                if (!needs(rows.get(0)[1], mark, applied)) continue;
                jdbc.sql("UPDATE website_features SET image_url = ? WHERE id = ?").params(saveWide("website", file.get()), rows.get(0)[0]).update();
                applied.add(mark);
                count++;
            } else if ("gallery".equals(slot)) {
                String mark = "wg-" + cols[0].trim();
                var rows = jdbc.sql("SELECT id, image_url FROM gallery_photos WHERE caption = ?").param(caption)
                    .query((rs, n) -> new String[] {rs.getString(1), rs.getString(2)}).list();
                if (rows.isEmpty()) {
                    if (applied.contains(mark)) continue; // Quản lý đã xóa ảnh này khỏi album: không thêm lại
                    int next = jdbc.sql("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM gallery_photos").query(Integer.class).single();
                    jdbc.sql("INSERT INTO gallery_photos (image_url, caption, sort_order, is_visible) VALUES (?, ?, ?, 1)")
                        .params(saveWide("gallery", file.get()), caption.isEmpty() ? null : caption, next).update();
                } else {
                    if (storage.read(rows.get(0)[1]) != null) continue;
                    jdbc.sql("UPDATE gallery_photos SET image_url = ? WHERE id = ?").params(saveWide("gallery", file.get()), rows.get(0)[0]).update();
                }
                applied.add(mark);
                count++;
            }
        }
        return count;
    }

    /** Chưa có ảnh và chưa từng gắn, hoặc đã gắn mà file trong uploads bị mất. */
    private boolean needs(String key, String mark, Set<String> applied) {
        return key == null ? !applied.contains(mark) : storage.read(key) == null;
    }

    private String saveWide(String folder, Path file) throws IOException {
        ImageProcessor.Image image = ImageProcessor.processSeed(Files.readAllBytes(file), file.getFileName().toString(), ImageProcessor.WIDE_SIDE);
        return storage.save(folder, image.content(), image.extension());
    }

    private Optional<Path> imageFile(Path folder, String baseName) {
        for (String ext : EXTS) {
            Path p = folder.resolve(baseName + "." + ext);
            if (Files.isRegularFile(p)) return Optional.of(p);
            Path upper = folder.resolve(baseName + "." + ext.toUpperCase(Locale.ROOT));
            if (Files.isRegularFile(upper)) return Optional.of(upper);
        }
        return Optional.empty();
    }

    private String save(String folder, Path file) throws IOException {
        ImageProcessor.Image image = ImageProcessor.processSeed(Files.readAllBytes(file), file.getFileName().toString());
        return storage.save(folder, image.content(), image.extension());
    }

    /**
     * Có gắn / thay ảnh mẫu cho mục này không:
     *  - chưa có ảnh: gắn nếu chưa từng gắn (Quản lý đã bỏ ảnh thì thôi);
     *  - file ảnh trong uploads mất: gắn lại;
     *  - đã ghi nhớ lần chép: thay khi file mẫu đổi VÀ mục vẫn dùng đúng ảnh đã chép;
     *  - chưa ghi nhớ (CSDL cũ): thay một lần nếu ảnh do bộ này gắn và mục chưa từng được sửa qua giao diện.
     */
    private boolean shouldApply(String mark, String key, Path file, Set<String> applied, String refTable, String refId,
                                String editAction) throws IOException {
        if (key == null) return !applied.contains(mark);
        if (storage.read(key) == null) return true;
        String version = versions.get(mark);
        if (version != null) {
            int at = version.indexOf('@');
            String hash = version.substring(0, at), copiedKey = version.substring(at + 1);
            return copiedKey.equals(key) && !hash.equals(fingerprint(file));
        }
        if (!applied.contains(mark)) return false; // ảnh Quản lý tự thêm
        boolean edited = jdbc.sql("SELECT COUNT(*) FROM audit_logs WHERE ref_table = ? AND ref_id = ? AND action = ?")
            .params(refTable, Long.parseLong(refId), editAction).query(Long.class).single() > 0;
        return !edited;
    }

    /** Ghi nhớ lần chép; ảnh cũ do bộ này chép (đã được thay) thì xóa khỏi kho ảnh. */
    private void remember(String mark, String oldKey, String newKey, Path file, Set<String> applied) throws IOException {
        if (oldKey != null && storage.read(oldKey) != null) {
            storage.delete(oldKey);
            replaced++;
        }
        versions.put(mark, fingerprint(file) + "@" + newKey);
        applied.add(mark);
    }

    private static String fingerprint(Path file) throws IOException {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(file));
            return HexFormat.of().formatHex(digest, 0, 8);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, String> readVersions() {
        String v = jdbc.sql("SELECT setting_value FROM system_settings WHERE setting_key = ?").param(VERSIONS)
            .query((rs, n) -> rs.getString(1)).list().stream().findFirst().orElse(null);
        Map<String, String> out = new LinkedHashMap<>();
        if (v != null) for (String part : v.split(";")) {
            int eq = part.indexOf('='), at = part.indexOf('@');
            if (eq > 0 && at > eq) out.put(part.substring(0, eq).trim(), part.substring(eq + 1).trim());
        }
        return out;
    }

    private Set<String> readApplied() {
        String v = jdbc.sql("SELECT setting_value FROM system_settings WHERE setting_key = ?").param(SETTING)
            .query((rs, n) -> rs.getString(1)).list().stream().findFirst().orElse(null);
        Set<String> out = new LinkedHashSet<>();
        if (v != null) for (String s : v.split(",")) if (!s.isBlank()) out.add(s.trim());
        return out;
    }

    private void saveApplied(Set<String> applied) {
        saveSetting(SETTING, String.join(",", applied), "Chỉ môi trường dev: mã món / ảnh bìa đã gắn ảnh mẫu (không gắn lại)");
    }

    private void saveSetting(String settingKey, String value, String description) {
        int updated = jdbc.sql("UPDATE system_settings SET setting_value = ? WHERE setting_key = ?").params(value, settingKey).update();
        if (updated == 0) {
            jdbc.sql("INSERT INTO system_settings (setting_key, setting_value, value_type, description) VALUES (?, ?, 'string', ?)")
                .params(settingKey, value, description).update();
        }
    }
}
