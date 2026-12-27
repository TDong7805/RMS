package com.rms.ordering;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Đẩy "có thay đổi" tới màn hình đang mở qua Server-Sent Events (một chiều, máy chủ → trình duyệt).
 *
 * Kênh: "kitchen" (màn hình bếp), "cashier" (khu thu ngân), "waiter" (nhân viên phục vụ), "table:{id}" (trang đặt món
 * của một bàn), "manager" / "warehouse" (các trang của Quản lý / Kho), "user:{id}" (thông báo mới của một tài khoản,
 * sự kiện tên "notification"). Thay đổi ở kênh "cashier" / "kitchen" cũng báo kênh "manager" (Tổng quan, Xem số liệu,
 * Lịch đặt bàn); thay đổi ở kênh "kitchen" (món xuống bếp tự trừ kho, công thức) cũng báo kênh "warehouse". Phục vụ dùng chung dữ liệu sơ đồ bàn với thu ngân nên mọi thay đổi của kênh "cashier" cũng báo kênh "waiter".
 * Riêng sự kiện "layout" (quản lý sửa sơ đồ bàn) mang theo {areaId, areaName} để màn hình phục vụ hiện thông báo.
 * Sự kiện chỉ báo kênh nào đổi; trình duyệt tự tải lại dữ liệu qua API thường, nên không lộ dữ liệu qua kênh
 * và không lo lệch trạng thái. Sự kiện phát SAU KHI giao dịch commit để màn hình không đọc phải dữ liệu cũ.
 * Mất kết nối thì EventSource ở trình duyệt tự nối lại; giao diện còn tự làm mới định kỳ làm dự phòng.
 */
@Component
public class LiveEvents {
    private static final Logger log = LoggerFactory.getLogger(LiveEvents.class);
    /** Mỗi kết nối sống tối đa 30 phút rồi trình duyệt tự nối lại (tránh kết nối treo). */
    private static final long TIMEOUT_MS = 30 * 60 * 1000L;

    public static final String KITCHEN = "kitchen";
    public static final String CASHIER = "cashier";
    public static final String WAITER = "waiter";
    public static final String MANAGER = "manager";
    public static final String WAREHOUSE = "warehouse";

    public static String table(long tableId) {
        return "table:" + tableId;
    }

    /** Kênh riêng của một tài khoản: chỉ nhận sự kiện "notification" khi có thông báo mới gửi cho tài khoản đó. */
    public static String user(long userId) {
        return "user:" + userId;
    }

    private final Map<String, Set<SseEmitter>> channels = new ConcurrentHashMap<>();

    /**
     * Một kết nối nghe một hoặc nhiều kênh (vd. "cashier" + "user:{id}"), để mỗi tab chỉ giữ một kết nối SSE:
     * trình duyệt giới hạn khoảng 6 kết nối HTTP/1.1 tới cùng một địa chỉ, tính chung mọi tab.
     */
    public SseEmitter subscribe(String... names) {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        List<Set<SseEmitter>> sets = new ArrayList<>();
        for (String name : names) {
            Set<SseEmitter> set = channels.computeIfAbsent(name, k -> new CopyOnWriteArraySet<>());
            set.add(emitter);
            sets.add(set);
        }
        Runnable remove = () -> sets.forEach(set -> set.remove(emitter));
        emitter.onCompletion(remove);
        emitter.onTimeout(remove);
        emitter.onError(e -> remove.run());
        try {
            emitter.send(SseEmitter.event().name("ready").data(names.length == 0 ? "" : names[0]));
        } catch (IOException e) {
            remove.run();
        }
        return emitter;
    }

    /** Báo các tài khoản có thông báo mới (sau khi giao dịch commit): chuông tải lại ngay, không chờ hỏi định kỳ. */
    public void notifyUsers(Collection<Long> userIds) {
        if (userIds.isEmpty()) return;
        List<Long> ids = List.copyOf(userIds);
        Runnable r = () -> ids.forEach(id -> emit(user(id), "notification", "new"));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    r.run();
                }
            });
        } else {
            r.run();
        }
    }

    /** Báo các kênh có thay đổi (sau khi giao dịch hiện tại commit; không có giao dịch thì gửi ngay). */
    public void publish(String... names) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send(names);
                }
            });
        } else {
            send(names);
        }
    }

    /**
     * Quản lý sửa khu vực / bàn: báo màn hình thu ngân và phục vụ tải lại sơ đồ, kèm khu vực bị đổi
     * (areaId null = nhiều khu, vd. đổi thứ tự khu vực).
     */
    public void publishLayout(Long areaId, String areaName) {
        String json = "{\"areaId\":" + (areaId == null ? "null" : "\"" + areaId + "\"") + ",\"areaName\":"
            + (areaName == null ? "null" : "\"" + areaName.replace("\\", "\\\\").replace("\"", "\\\"") + "\"") + "}";
        Runnable r = () -> {
            emit(CASHIER, "layout", json);
            emit(WAITER, "layout", json);
        };
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    r.run();
                }
            });
        } else {
            r.run();
        }
    }

    private void send(String... names) {
        java.util.LinkedHashSet<String> targets = new java.util.LinkedHashSet<>(java.util.Arrays.asList(names));
        if (targets.contains(CASHIER)) targets.add(WAITER);
        if (targets.contains(CASHIER) || targets.contains(KITCHEN)) targets.add(MANAGER);
        if (targets.contains(KITCHEN)) targets.add(WAREHOUSE);
        for (String name : targets) emit(name, "change", name);
    }

    private void emit(String channel, String event, String data) {
        Set<SseEmitter> set = channels.get(channel);
        if (set == null) return;
        for (SseEmitter e : set) {
            try {
                e.send(SseEmitter.event().name(event).data(data));
            } catch (IOException | IllegalStateException ex) {
                set.remove(e);
            }
        }
    }

    /** Nhịp giữ kết nối (một số proxy cắt kết nối im lặng lâu) và dọn kết nối chết. */
    @Scheduled(fixedRate = 25_000)
    public void heartbeat() {
        channels.forEach((name, set) -> {
            for (SseEmitter e : set) {
                try {
                    e.send(SseEmitter.event().comment("ping"));
                } catch (IOException | IllegalStateException ex) {
                    set.remove(e);
                }
            }
        });
        log.trace("SSE channels: {}", channels.keySet());
    }
}
