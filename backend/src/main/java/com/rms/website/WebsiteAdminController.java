package com.rms.website;

import com.rms.website.WebsiteContentService.Content;
import com.rms.website.WebsiteContentService.ContentInput;
import com.rms.website.WebsiteContentService.MenuCategory;
import com.rms.website.WebsiteContentService.VisibilityInput;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Cấu hình website khách hàng — chỉ Quản lý nhà hàng (thuộc khối /api/** của SecurityConfig):
 * GET    /api/website/content                     slogan, danh hiệu, ảnh bìa sách thực đơn, giới thiệu quán
 * PUT    /api/website/content                     ảnh heroImage (bìa sách thực đơn) / aboutImage theo quy ước ImageStore
 * GET    /api/website/menu                        danh mục + món kèm cờ showOnWebsite
 * PATCH  /api/website/menu/categories/{id}        {visible}
 * PATCH  /api/website/menu/dishes/{id}            {visible}
 * (V36 bỏ API album ảnh /gallery và món đặc trưng / trải nghiệm /features — website mới không dùng.)
 */
@RestController
@RequestMapping("/api/website")
public class WebsiteAdminController {
    private final WebsiteContentService service;

    public WebsiteAdminController(WebsiteContentService service) {
        this.service = service;
    }

    @GetMapping("/content")
    public Content content() {
        return service.content();
    }

    @PutMapping("/content")
    public Content updateContent(@RequestBody ContentInput in) {
        return service.updateContent(in);
    }

    @GetMapping("/menu")
    public List<MenuCategory> menu() {
        return service.menu();
    }

    @PatchMapping("/menu/categories/{id}")
    public List<MenuCategory> setCategoryVisible(@PathVariable String id, @RequestBody VisibilityInput in) {
        return service.setCategoryVisible(id, in);
    }

    @PatchMapping("/menu/dishes/{id}")
    public List<MenuCategory> setDishVisible(@PathVariable String id, @RequestBody VisibilityInput in) {
        return service.setDishVisible(id, in);
    }
}
