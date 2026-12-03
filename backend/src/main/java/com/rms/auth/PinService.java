package com.rms.auth;

import com.rms.common.BusinessException;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Mã PIN 4 số của từng người (V31): chọn "người đứng máy" ở màn thu ngân dùng chung và để quản lý duyệt tại quầy.
 * Sai {@value #MAX_FAILED} lần liền → khóa PIN {@value #LOCK_MINUTES} phút. Số lần sai được ghi trong transaction RIÊNG
 * để không bị hoàn tác khi thao tác bên ngoài thất bại vì chính lỗi sai PIN.
 */
@Service
public class PinService {
    static final int MAX_FAILED = 5;
    static final int LOCK_MINUTES = 5;
    private static final Pattern PIN = Pattern.compile("[0-9]{4}");

    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final TransactionTemplate separate;

    public PinService(JdbcClient jdbc, PasswordEncoder encoder, PlatformTransactionManager tx) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.separate = new TransactionTemplate(tx);
        this.separate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private record PinRow(String fullName, String passwordHash, String pinHash, int failed, LocalDateTime lockedUntil) {}

    private PinRow row(long userId) {
        return jdbc.sql("SELECT full_name, password_hash, pin_hash, pin_failed, pin_locked_until FROM users WHERE id = ? AND deleted_at IS NULL")
            .param(userId)
            .query((rs, n) -> new PinRow(rs.getString("full_name"), rs.getString("password_hash"), rs.getString("pin_hash"),
                rs.getInt("pin_failed"), Db.dateTime(rs, "pin_locked_until")))
            .optional().orElseThrow(() -> BusinessException.notFound("Không tìm thấy tài khoản"));
    }

    /** Người dùng tự đặt / đổi PIN: phải nhập đúng mật khẩu hiện tại. */
    public void set(long userId, String currentPassword, String pin) {
        PinRow r = row(userId);
        var e = new ValidationException.Collector();
        if (currentPassword == null || currentPassword.isEmpty()) e.add("currentPassword", "Vui lòng nhập mật khẩu hiện tại");
        else if (!encoder.matches(currentPassword, r.passwordHash())) e.add("currentPassword", "Mật khẩu hiện tại không đúng");
        if (pin == null || !PIN.matcher(pin).matches()) e.add("pin", "Mã PIN phải gồm đúng 4 chữ số");
        e.throwIfAny();
        jdbc.sql("UPDATE users SET pin_hash = ?, pin_failed = 0, pin_locked_until = NULL WHERE id = ?")
            .params(encoder.encode(pin), userId).update();
    }

    /** Quản lý xóa PIN của người quên mã; người đó tự đặt lại ở trang Đổi mật khẩu. */
    public void clear(long userId) {
        row(userId);
        jdbc.sql("UPDATE users SET pin_hash = NULL, pin_failed = 0, pin_locked_until = NULL WHERE id = ?").param(userId).update();
    }

    public boolean hasPin(long userId) {
        return row(userId).pinHash() != null;
    }

    /** Kiểm PIN của một người; sai thì ném lỗi tại ô {@code field} (422), đang khóa thì 423. */
    public void verify(long userId, String pin, String field) {
        PinRow r = row(userId);
        LocalDateTime now = Times.now();
        if (r.lockedUntil() != null && r.lockedUntil().isAfter(now)) throw locked(r.lockedUntil(), now);
        if (r.pinHash() == null) throw new ValidationException(field, r.fullName() + " chưa đặt mã PIN");
        if (pin == null || !PIN.matcher(pin).matches()) throw new ValidationException(field, "Mã PIN gồm đúng 4 chữ số");
        if (encoder.matches(pin, r.pinHash())) {
            if (r.failed() > 0 || r.lockedUntil() != null)
                jdbc.sql("UPDATE users SET pin_failed = 0, pin_locked_until = NULL WHERE id = ?").param(userId).update();
            return;
        }
        int failed = r.failed() + 1;
        LocalDateTime lockUntil = failed >= MAX_FAILED ? now.plusMinutes(LOCK_MINUTES) : null;
        separate.executeWithoutResult(s -> jdbc.sql("UPDATE users SET pin_failed = ?, pin_locked_until = ? WHERE id = ?")
            .params(lockUntil == null ? failed : 0, lockUntil, userId).update());
        if (lockUntil != null) throw locked(lockUntil, now);
        throw new ValidationException(field, "Mã PIN không đúng (còn " + (MAX_FAILED - failed) + " lần thử)");
    }

    private static BusinessException locked(LocalDateTime until, LocalDateTime now) {
        long min = Math.max(1, (Duration.between(now, until).getSeconds() + 59) / 60);
        return new BusinessException("Mã PIN bị khóa " + LOCK_MINUTES + " phút vì nhập sai nhiều lần. Thử lại sau " + min + " phút.",
            HttpStatus.LOCKED);
    }

    /** Quản lý duyệt tại quầy: kiểm người được chọn là quản lý đang hoạt động và PIN đúng. Trả id quản lý. */
    public long requireManager(String managerIdText, String pin) {
        Long id = Ids.parseOrNull(managerIdText);
        boolean manager = id != null && jdbc.sql("""
                SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ? AND r.code = 'manager' AND u.status = 'active' AND u.deleted_at IS NULL
                """).param(id).query(Integer.class).single() > 0;
        if (!manager) throw new ValidationException("managerId", "Chọn quản lý duyệt");
        verify(id, pin, "managerPin");
        return id;
    }
}
