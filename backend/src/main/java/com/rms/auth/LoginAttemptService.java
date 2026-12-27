package com.rms.auth;

import com.rms.common.AttemptGuard;
import java.time.Duration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/**
 * Chống dò mật khẩu (không khóa hẳn tài khoản — việc khóa là của quản lý). Lưu trong bộ nhớ, xem {@link AttemptGuard}.
 * <ul>
 *   <li><b>Theo cặp tên đăng nhập + IP:</b> sai {@value #MAX_FAILURES} lần thì chặn cặp đó {@link #LOCK_TIME}. Người lạ
 *       nhập sai từ máy mình chỉ tự chặn mình, chủ tài khoản ở máy khác vẫn đăng nhập được (BUG-007).</li>
 *   <li><b>Trần theo tên đăng nhập:</b> tổng {@value #USER_MAX_FAILURES} lần sai từ mọi IP trong {@link #USER_WINDOW}
 *       thì chặn tên đó {@link #USER_LOCK_TIME} — chặn dò phân tán nhiều IP. Một IP tự nó chỉ thử được
 *       {@value #MAX_FAILURES} lần / {@link #LOCK_TIME} nên không một mình chạm được trần này.</li>
 *   <li>Lần thử được giữ chỗ trước khi so bcrypt, nên gửi đồng thời nhiều yêu cầu cũng không vượt giới hạn (BUG-002).</li>
 * </ul>
 */
@Service
public class LoginAttemptService {
    static final int MAX_FAILURES = 5;
    static final Duration LOCK_TIME = Duration.ofMinutes(5);
    static final int USER_MAX_FAILURES = 20;
    static final Duration USER_WINDOW = Duration.ofMinutes(15);
    static final Duration USER_LOCK_TIME = Duration.ofMinutes(15);

    private final AttemptGuard<String> byUserAndIp = new AttemptGuard<>(MAX_FAILURES, LOCK_TIME, USER_WINDOW);
    private final AttemptGuard<String> byUser = new AttemptGuard<>(USER_MAX_FAILURES, USER_LOCK_TIME, USER_WINDOW);

    /**
     * Kết quả giữ chỗ một lần đăng nhập.
     * {@code minutesBlocked > 0}: đang bị chặn, không được so mật khẩu.
     * {@code left}: số lần còn được sai nếu lần này sai (lấy mức thấp hơn của hai tầng);
     * {@code lockMinutes}: số phút sẽ bị chặn khi {@code left} về 0 (tầng nào chạm trước thì theo tầng đó).
     */
    public record Ticket(long minutesBlocked, int left, long lockMinutes) {
        public boolean blocked() {
            return minutesBlocked > 0;
        }
    }

    /** Giữ chỗ một lần đăng nhập (gọi TRƯỚC khi so mật khẩu). */
    public Ticket reserve(String username, String ip) {
        String pair = username + "|" + ip;
        long pairBlocked = byUserAndIp.minutesBlocked(pair);
        if (pairBlocked > 0) return new Ticket(pairBlocked, 0, 0);
        long userBlocked = byUser.minutesBlocked(username);
        if (userBlocked > 0) return new Ticket(userBlocked, 0, 0);
        var t = byUserAndIp.reserve(pair);
        if (t.blocked()) return new Ticket(t.minutesBlocked(), 0, 0);
        var u = byUser.reserve(username);
        if (u.blocked()) return new Ticket(u.minutesBlocked(), 0, 0);
        boolean userFirst = u.left() < t.left();
        return new Ticket(0, Math.min(t.left(), u.left()),
            (userFirst ? USER_LOCK_TIME : LOCK_TIME).toMinutes());
    }

    public void succeeded(String username, String ip) {
        byUserAndIp.succeeded(username + "|" + ip);
        byUser.succeeded(username);
    }

    @Scheduled(fixedDelay = 10 * 60 * 1000)
    public void purge() {
        byUserAndIp.purge();
        byUser.purge();
    }
}
