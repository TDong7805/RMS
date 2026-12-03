package com.rms.common;

import com.rms.auth.AuthUser;
import jakarta.servlet.http.HttpSession;
import java.io.Serializable;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Người dùng đang thao tác, lấy từ phiên đăng nhập (com.rms.auth).
 * Mọi service gọi get() (vd. AuditService ghi nhật ký) nên không phải biết chi tiết đăng nhập.
 *
 * Màn hình dùng chung (khu.thu.ngan, V30) còn có "người đứng máy" (đợt Thu ngân 04/12/2026): thu ngân thật chọn mình
 * bằng mã PIN, lưu trong phiên ở khóa {@link #OPERATOR}. {@link #actor()} / {@link #actorId()} trả người đứng máy nếu có,
 * nên tiền thu, món hủy và nhật ký ghi đúng người.
 */
@Service
public class CurrentUserService {
    public static final String OPERATOR = "rms.operator";

    public record CurrentUser(long id, String username, String fullName, String role) {}

    /** Người đứng máy lưu trong phiên (phải Serializable vì phiên ghi vào MySQL). */
    public record Operator(long id, String username, String fullName) implements Serializable {}

    private final JdbcClient jdbc;

    public CurrentUserService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Tài khoản đang đăng nhập (với màn dùng chung là chính tài khoản màn hình). */
    public CurrentUser get() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUser user) {
            return new CurrentUser(user.id(), user.username(), user.fullName(), user.role());
        }
        throw new BusinessException("Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.", HttpStatus.UNAUTHORIZED);
    }

    /** Phiên hiện tại là màn hình dùng chung (quyền *_SCREEN). */
    public boolean isSharedScreen() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(g -> g.getAuthority().endsWith("_SCREEN"));
    }

    private static HttpSession session(boolean create) {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes sra)
            return sra.getRequest().getSession(create);
        return null;
    }

    /** Người đứng máy đã chọn (null nếu chưa chọn hoặc không phải màn dùng chung). */
    public Operator operator() {
        if (!isSharedScreen()) return null;
        HttpSession s = session(false);
        return s != null && s.getAttribute(OPERATOR) instanceof Operator op ? op : null;
    }

    public void setOperator(Operator op) {
        HttpSession s = session(true);
        if (op == null) { if (s != null) s.removeAttribute(OPERATOR); }
        else s.setAttribute(OPERATOR, op);
    }

    /** Người thực sự thao tác: người đứng máy nếu có, không thì tài khoản đăng nhập. */
    public CurrentUser actor() {
        CurrentUser me = get();
        Operator op = operator();
        return op == null ? me : new CurrentUser(op.id(), op.username(), op.fullName(), me.role());
    }

    public long actorId() {
        return actor().id();
    }

    /**
     * Dùng trước thao tác tiền / hủy: màn dùng chung phải đã chọn người đứng máy, và người đó vẫn còn là thu ngân
     * đang hoạt động (quản lý khóa tài khoản giữa ca thì phải chọn lại). Trả id người thao tác.
     */
    public long requireActor() {
        if (!isSharedScreen()) return get().id();
        Operator op = operator();
        boolean valid = op != null && jdbc.sql("""
                SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ? AND r.code = 'cashier' AND u.status = 'active' AND u.deleted_at IS NULL AND u.shared_screen = 0
                """).param(op.id()).query(Integer.class).single() > 0;
        if (!valid) {
            if (op != null) setOperator(null);
            throw new BusinessException("Chọn người đứng máy trước.", HttpStatus.CONFLICT);
        }
        return op.id();
    }
}
