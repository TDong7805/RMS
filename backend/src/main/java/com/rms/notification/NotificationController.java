package com.rms.notification;

import com.rms.notification.NotificationService.Item;
import com.rms.notification.NotificationService.ListResponse;
import com.rms.common.CurrentUserService;
import com.rms.ordering.LiveEvents;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Thông báo của tài khoản đang đăng nhập (mọi vai trò nội bộ):
 * GET   /api/notifications                {items, unreadCount, total} — mới nhất trước, trong 30 ngày
 * PATCH /api/notifications/{id}/read      đánh dấu một thông báo đã đọc
 * PATCH /api/notifications/read-all       {affected}
 * GET   /api/notifications/stream         SSE: "notification" khi có thông báo mới cho tài khoản này; Quản lý / Kho
 *                                         nghe thêm kênh "manager" / "warehouse" ("change": dữ liệu khu khác đổi).
 *                                         Thu ngân, phục vụ nhận "notification" qua kênh sẵn có của khu mình.
 */
@RestController
public class NotificationController {
    private final NotificationService service;
    private final CurrentUserService currentUser;
    private final LiveEvents live;

    public NotificationController(NotificationService service, CurrentUserService currentUser, LiveEvents live) {
        this.service = service;
        this.currentUser = currentUser;
        this.live = live;
    }

    @GetMapping(value = "/api/notifications/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        var me = currentUser.get();
        String self = LiveEvents.user(me.id());
        return switch (me.role()) {
            case "manager" -> live.subscribe(self, LiveEvents.MANAGER);
            case "warehouse" -> live.subscribe(self, LiveEvents.WAREHOUSE);
            default -> live.subscribe(self);
        };
    }

    @GetMapping("/api/notifications")
    public ListResponse list() {
        return service.list();
    }

    @PatchMapping("/api/notifications/read-all")
    public Map<String, Integer> readAll() {
        return Map.of("affected", service.markAllRead());
    }

    @PatchMapping("/api/notifications/{id}/read")
    public Item read(@PathVariable String id) {
        return service.markRead(id);
    }
}
