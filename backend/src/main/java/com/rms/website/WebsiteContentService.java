package com.rms.website;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Rules;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import com.rms.storage.ImageStore;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cấu hình website khách hàng (Quản lý nhà hàng — Cấu hình hệ thống → tab "Website khách hàng"):
 *  - Nội dung (website_content, 1 dòng): slogan, danh hiệu + ảnh bìa sách thực đơn, phần "Giới thiệu quán".
 *    (V36 bỏ các mục website mới không dùng: album ảnh, món đặc trưng, trải nghiệm, lời bếp trưởng, ảnh đặt bàn, mạng xã hội, bản đồ.)
 *  - Thực đơn trên website: bật / tắt show_on_website của danh mục và món (không ảnh hưởng trang gọi món QR).
 * Tên, logo, liên hệ, giờ mở cửa vẫn sửa ở tab "Thông tin nhà hàng" (SettingsService) — website đọc chung dữ liệu đó.
 */
@Service
public class WebsiteContentService {
    static final int MAX_ABOUT = 5000;
    static final int MAX_HIGHLIGHTS = 6;

    /** aboutHighlights: mỗi dòng một điểm nhấn. heroImage = ảnh bìa sách thực đơn. Ảnh trả về địa chỉ /uploads/... (null = chưa có). */
    public record Content(String slogan, String award, String heroImage, String aboutTitle, String aboutContent,
                          String aboutHighlights, String aboutImage, String updatedAt) {}

    /** Ảnh: data URL khi chọn ảnh mới, địa chỉ ảnh hiện tại để giữ nguyên, rỗng / null để bỏ ảnh. */
    public record ContentInput(String slogan, String award, String heroImage, String aboutTitle, String aboutContent,
                               String aboutHighlights, String aboutImage) {}

    public record MenuDish(String id, String code, String name, long price, String status, boolean showOnWebsite,
                           String image) {}

    public record MenuCategory(String id, String name, boolean active, boolean showOnWebsite, List<MenuDish> dishes) {}

    public record VisibilityInput(Boolean visible) {}

    private final JdbcClient jdbc;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final ImageStore images;

    public WebsiteContentService(JdbcClient jdbc, AuditService audit, CurrentUserService currentUser, ImageStore images) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.currentUser = currentUser;
        this.images = images;
    }

    /* ------------------------------------------------------------ Nội dung */

    /** Dòng website_content (ảnh là khóa lưu trữ) — PublicSiteService dùng chung. */
    record Row(String slogan, String award, String heroKey, String aboutTitle, String aboutContent,
               String highlights, String aboutKey, java.time.LocalDateTime updatedAt) {}

    Row row() {
        return jdbc.sql("SELECT * FROM website_content WHERE id = 1")
            .query((rs, n) -> new Row(Vi.trim(rs.getString("slogan")), Vi.trim(rs.getString("award")),
                rs.getString("hero_image_url"), Vi.trim(rs.getString("about_title")), Vi.trim(rs.getString("about_content")),
                Vi.trim(rs.getString("about_highlights")), rs.getString("about_image_url"), Db.dateTime(rs, "updated_at")))
            .optional()
            .orElseThrow(() -> BusinessException.notFound("Chưa có cấu hình website (thiếu dữ liệu V24)"));
    }

    public Content content() {
        Row r = row();
        return new Content(r.slogan(), r.award(), images.url(r.heroKey()), r.aboutTitle(), r.aboutContent(), r.highlights(),
            images.url(r.aboutKey()), Times.iso(r.updatedAt()));
    }

    @Transactional
    public Content updateContent(ContentInput in) {
        var e = new ValidationException.Collector();
        String slogan = Vi.collapse(in.slogan());
        String award = Vi.collapse(in.award());
        String aboutTitle = Vi.collapse(in.aboutTitle());
        String aboutContent = normalizeParagraphs(in.aboutContent());
        List<String> highlights = lines(in.aboutHighlights());
        if (slogan.length() > 200) e.add("slogan", "Slogan tối đa 200 ký tự");
        if (award.length() > 100) e.add("award", "Danh hiệu tối đa 100 ký tự");
        if (aboutTitle.length() > 150) e.add("aboutTitle", "Tiêu đề tối đa 150 ký tự");
        if (aboutContent.length() > MAX_ABOUT) e.add("aboutContent", "Nội dung giới thiệu tối đa " + MAX_ABOUT + " ký tự");
        if (highlights.size() > MAX_HIGHLIGHTS) e.add("aboutHighlights", "Tối đa " + MAX_HIGHLIGHTS + " điểm nhấn (mỗi dòng một điểm)");
        else if (highlights.stream().anyMatch(h -> h.length() > 120)) e.add("aboutHighlights", "Mỗi điểm nhấn tối đa 120 ký tự");
        e.throwIfAny();

        Row current = row();
        String hero = images.applyWide("website", in.heroImage(), current.heroKey(), "heroImage");
        String aboutImage = images.apply("website", in.aboutImage(), current.aboutKey(), "aboutImage");
        jdbc.sql("""
                UPDATE website_content
                SET slogan = ?, award = ?, hero_image_url = ?, about_title = ?, about_content = ?, about_highlights = ?,
                    about_image_url = ?, updated_by = ?
                WHERE id = 1
                """)
            .params(nullIfEmpty(slogan), nullIfEmpty(award), hero, nullIfEmpty(aboutTitle), nullIfEmpty(aboutContent),
                highlights.isEmpty() ? null : String.join("\n", highlights), aboutImage, currentUser.get().id())
            .update();
        audit.log("settings", "Cập nhật website khách hàng", "Cập nhật nội dung website: bìa sách thực đơn, giới thiệu quán");
        return content();
    }

    /* ------------------------------------------------------------ Thực đơn trên website */

    /** Mọi danh mục (kể cả đang tắt) và món kèm cờ hiện trên website — website chỉ hiện món đang bán của danh mục đang bật. */
    public List<MenuCategory> menu() {
        Map<Long, List<MenuDish>> dishes = new LinkedHashMap<>();
        jdbc.sql("SELECT id, code, name, category_id, price, status, show_on_website, image_url FROM dishes ORDER BY name")
            .query((rs, n) -> dishes.computeIfAbsent(rs.getLong("category_id"), k -> new ArrayList<>())
                .add(new MenuDish(Ids.str(rs.getLong("id")), rs.getString("code"), rs.getString("name"),
                    rs.getBigDecimal("price").longValue(), rs.getString("status"), rs.getBoolean("show_on_website"),
                    images.url(rs.getString("image_url")))))
            .list();
        return jdbc.sql("SELECT id, name, is_active, show_on_website FROM dish_categories ORDER BY sort_order, id")
            .query((rs, n) -> new MenuCategory(Ids.str(rs.getLong("id")), rs.getString("name"), rs.getBoolean("is_active"),
                rs.getBoolean("show_on_website"), dishes.getOrDefault(rs.getLong("id"), List.of())))
            .list();
    }

    @Transactional
    public List<MenuCategory> setCategoryVisible(String idText, VisibilityInput in) {
        long id = Ids.parse(idText, "Danh mục không còn tồn tại");
        boolean visible = requireVisible(in);
        String name = jdbc.sql("SELECT name FROM dish_categories WHERE id = ?").param(id).query(String.class).optional()
            .orElseThrow(() -> BusinessException.notFound("Danh mục không còn tồn tại"));
        jdbc.sql("UPDATE dish_categories SET show_on_website = ? WHERE id = ?").params(visible, id).update();
        audit.log("settings", "Thực đơn trên website", (visible ? "Hiện" : "Ẩn") + " danh mục \"" + name + "\" trên website",
            "dish_categories", id);
        return menu();
    }

    @Transactional
    public List<MenuCategory> setDishVisible(String idText, VisibilityInput in) {
        long id = Ids.parse(idText, "Món không còn tồn tại");
        boolean visible = requireVisible(in);
        String name = jdbc.sql("SELECT name FROM dishes WHERE id = ?").param(id).query(String.class).optional()
            .orElseThrow(() -> BusinessException.notFound("Món không còn tồn tại"));
        jdbc.sql("UPDATE dishes SET show_on_website = ? WHERE id = ?").params(visible, id).update();
        audit.log("settings", "Thực đơn trên website", (visible ? "Hiện" : "Ẩn") + " món \"" + name + "\" trên website", "dishes", id);
        return menu();
    }

    /* ------------------------------------------------------------ Tiện ích */

    private static boolean requireVisible(VisibilityInput in) {
        if (in == null || in.visible() == null) throw new ValidationException("visible", "Thiếu trạng thái hiển thị");
        return in.visible();
    }

    /** Tách dòng, bỏ dòng trống, gộp khoảng trắng trong từng dòng. */
    static List<String> lines(String text) {
        if (text == null) return List.of();
        return Arrays.stream(text.split("\\r?\\n")).map(Vi::collapse).filter(s -> !s.isEmpty()).toList();
    }

    /** Giữ xuống dòng giữa các đoạn, bỏ dòng trống thừa. */
    private static String normalizeParagraphs(String text) {
        return String.join("\n", lines(text));
    }

    private static String nullIfEmpty(String s) {
        return s == null || s.isEmpty() ? null : s;
    }
}
