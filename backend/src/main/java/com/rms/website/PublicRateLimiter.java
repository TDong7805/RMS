package com.rms.website;

import com.rms.common.BusinessException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Chống gửi dồn dập từ trang công khai (không đăng nhập): mỗi IP tối đa {@value #MAX_PER_WINDOW} lần gửi đặt bàn trong
 * {@link #WINDOW}. Lưu trong bộ nhớ giống LoginAttemptService — khởi động lại backend thì bộ đếm về 0, đủ cho một nhà hàng.
 * IP lấy từ request.getRemoteAddr() (đã là IP thật khi chạy sau proxy tin cậy, xem server.forward-headers-strategy).
 */
@Component
public class PublicRateLimiter {
    static final int MAX_PER_WINDOW = 5;
    static final Duration WINDOW = Duration.ofMinutes(10);

    private final Map<String, Deque<Instant>> hits = new ConcurrentHashMap<>();

    /**
     * Chatbot công khai (BUG-011), tính trong {@link #CHAT_WINDOW}: website mỗi IP tối đa {@value #CHAT_MAX_PER_WINDOW} câu;
     * trang QR mỗi bàn tối đa {@value #TABLE_CHAT_MAX_PER_WINDOW} câu — tính theo bàn chứ không theo IP, vì khách dùng
     * Wi-Fi nhà hàng thường chung một IP công khai, giới hạn theo IP sẽ chặn nhầm cả quán.
     */
    public static final int CHAT_MAX_PER_WINDOW = 20;
    public static final int TABLE_CHAT_MAX_PER_WINDOW = 40;
    public static final Duration CHAT_WINDOW = Duration.ofMinutes(1);

    /** Ghi nhận một lần gửi; trả số phút phải chờ (làm tròn lên) nếu đã vượt giới hạn, 0 nếu được phép. */
    public long tryAcquire(String key) {
        return tryAcquire(key, MAX_PER_WINDOW, WINDOW);
    }

    /** Một câu hỏi chatbot website từ IP này; hỏi quá nhiều thì 429. */
    public void checkChat(String ip) {
        checkChat("chat|" + ip, CHAT_MAX_PER_WINDOW);
    }

    /** Một câu hỏi trợ lý gọi món của bàn có mã QR này; hỏi quá nhiều thì 429. */
    public void checkTableChat(String qrToken) {
        checkChat("chat-qr|" + qrToken, TABLE_CHAT_MAX_PER_WINDOW);
    }

    private void checkChat(String key, int max) {
        if (tryAcquire(key, max, CHAT_WINDOW) > 0) {
            throw new BusinessException("Bạn hỏi hơi nhanh, vui lòng đợi một phút rồi hỏi tiếp nhé.", HttpStatus.TOO_MANY_REQUESTS);
        }
    }

    /** Cửa sổ trượt: tối đa max lần trong window (window không dài hơn {@link #WINDOW} để purge() dọn đúng). */
    long tryAcquire(String key, int max, Duration window) {
        Instant now = Instant.now();
        Deque<Instant> q = hits.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst().isBefore(now.minus(window))) q.pollFirst();
            if (q.size() >= max) {
                Duration left = Duration.between(now, q.peekFirst().plus(window));
                return Math.max(1, (left.toSeconds() + 59) / 60);
            }
            q.addLast(now);
            return 0;
        }
    }

    /** Dọn IP không còn lượt nào trong cửa sổ — tránh bộ nhớ tăng dần. */
    @Scheduled(fixedDelay = 15 * 60 * 1000)
    public void purge() {
        Instant limit = Instant.now().minus(WINDOW);
        hits.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                return e.getValue().isEmpty() || e.getValue().peekLast().isBefore(limit);
            }
        });
    }
}
