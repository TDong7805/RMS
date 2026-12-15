package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.SystemSettings;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * V43 — Mã PIN người đứng máy.
 * <ul>
 *   <li>Máy quầy dùng chung một tài khoản; khi thu tiền, mở ca hay kết ca két thì chọn tên thu ngân đang đứng quầy (KT-09).
 *       Bật {@value #REQUIRE_KEY} thì phải nhập thêm mã PIN 4 số của chính người đó.</li>
 *   <li>Thu ngân (tài khoản riêng) tự đặt / đổi / xóa PIN ở Cổng nhân viên → Hồ sơ, phải nhập mật khẩu đăng nhập.
 *       Quản lý xem ai đã đặt và xóa được PIN của một thu ngân (lộ mã, nghỉ việc).</li>
 *   <li>Nhập sai {@value #MAX_FAILURES} lần liên tiếp cho cùng một thu ngân thì tạm chặn PIN của người đó
 *       {@link #LOCK_TIME}. Bộ đếm lưu trong bộ nhớ như {@code LoginAttemptService}.</li>
 * </ul>
 */
@Service
public class CashierPinService {
    static final String REQUIRE_KEY = "cashier.require_pin";
    static final int MAX_FAILURES = 5;
    static final Duration LOCK_TIME = Duration.ofMinutes(10);
    private static final Pattern PIN = Pattern.compile("^\\d{4}$");

    /** Một thu ngân trong bảng cấu hình của Quản lý. */
    public record CashierPin(String id, String name, String status, boolean hasPin, String pinSetAt) {}

    public record Policy(boolean required, List<CashierPin> cashiers) {}

    public record PolicyInput(Boolean required) {}

    /** Hồ sơ của tôi: applicable = tài khoản thu ngân riêng (mới đặt PIN được). */
    public record MyPin(boolean applicable, boolean required, boolean set, String setAt) {}

    public record SetPinInput(String currentPassword, String pin, String confirmPin) {}

    public record RemovePinInput(String currentPassword) {}

    private record Attempt(int failures, Instant lockedUntil) {}

    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final SystemSettings settings;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final Map<Long, Attempt> attempts = new ConcurrentHashMap<>();

    public CashierPinService(JdbcClient jdbc, PasswordEncoder encoder, SystemSettings settings, AuditService audit,
                             CurrentUserService currentUser) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.settings = settings;
        this.audit = audit;
        this.currentUser = currentUser;
    }

    public boolean required() {
        return "true".equalsIgnoreCase(settings.string(REQUIRE_KEY, "false").trim());
    }

    /* ------------------------------------------------------------------ Cấu hình (Quản lý) */

    public Policy policy() {
        List<CashierPin> rows = jdbc.sql("""
                SELECT u.id, u.full_name, u.status, u.cashier_pin_hash IS NOT NULL AS has_pin, u.cashier_pin_set_at
                FROM users u JOIN roles r ON r.id = u.role_id
                WHERE r.code = 'cashier' AND u.shared_screen = 0 AND u.deleted_at IS NULL
                ORDER BY u.status = 'active' DESC, u.full_name
                """).query((rs, n) -> new CashierPin(Ids.str(rs.getLong("id")), Vi.trim(rs.getString("full_name")),
                rs.getString("status"), rs.getBoolean("has_pin"), Times.iso(Db.dateTime(rs, "cashier_pin_set_at")))).list();
        return new Policy(required(), rows);
    }

    @Transactional
    public Policy updatePolicy(PolicyInput in) {
        if (in == null || in.required() == null) throw new ValidationException(Map.of("required", "Chọn bật hoặc tắt"));
        boolean old = required();
        settings.put(REQUIRE_KEY, String.valueOf(in.required()), "boolean", currentUser.get().id());
        if (old != in.required()) {
            audit.log("settings", in.required() ? "Bật nhập mã PIN thu ngân" : "Tắt nhập mã PIN thu ngân", null);
        }
        return policy();
    }

    /** Quản lý xóa PIN của một thu ngân (lộ mã, quên mã mà không nhớ mật khẩu…). Người đó đặt lại ở Hồ sơ. */
    @Transactional
    public Policy clearPin(String userIdText) {
        Long id = Ids.parseOrNull(userIdText);
        var name = id == null ? java.util.Optional.<String>empty() : jdbc.sql("""
                SELECT u.full_name FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ? AND r.code = 'cashier' AND u.shared_screen = 0 AND u.deleted_at IS NULL
                """).param(id).query(String.class).optional();
        if (name.isEmpty()) throw new BusinessException("Không tìm thấy thu ngân", HttpStatus.NOT_FOUND);
        int n = jdbc.sql("UPDATE users SET cashier_pin_hash = NULL, cashier_pin_set_at = NULL WHERE id = ? AND cashier_pin_hash IS NOT NULL")
            .param(id).update();
        if (n > 0) {
            attempts.remove(id);
            audit.log("auth", "Xóa mã PIN thu ngân", Vi.trim(name.get()), "users", id);
        }
        return policy();
    }

    /* ------------------------------------------------------------------ Hồ sơ của tôi (thu ngân) */

    public MyPin mine() {
        long me = currentUser.get().id();
        record Row(boolean applicable, String setAt) {}
        Row r = jdbc.sql("""
                SELECT (r.code = 'cashier' AND u.shared_screen = 0) AS applicable, u.cashier_pin_set_at,
                       u.cashier_pin_hash IS NOT NULL AS has_pin
                FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = ?
                """).param(me).query((rs, n) -> new Row(rs.getBoolean("applicable"),
                rs.getBoolean("has_pin") ? Times.iso(Db.dateTime(rs, "cashier_pin_set_at")) : null)).single();
        return new MyPin(r.applicable(), required(), r.setAt() != null, r.setAt());
    }

    @Transactional
    public MyPin setMine(SetPinInput in) {
        long me = applicableMe();
        String pin = Vi.trim(in == null ? null : in.pin());
        String confirm = Vi.trim(in == null ? null : in.confirmPin());
        var v = new ValidationException.Collector();
        checkPassword(me, in == null ? null : in.currentPassword(), v);
        if (!PIN.matcher(pin).matches()) v.add("pin", "Mã PIN gồm đúng 4 chữ số");
        else if (DiscountApprovalService.tooSimple(pin)) v.add("pin", "Mã quá dễ đoán (số lặp lại hoặc liên tiếp), chọn mã khác");
        if (confirm.isEmpty()) v.add("confirmPin", "Vui lòng nhập lại mã PIN");
        else if (!confirm.equals(pin)) v.add("confirmPin", "Mã PIN nhập lại không khớp");
        v.throwIfAny();
        boolean had = jdbc.sql("SELECT cashier_pin_hash IS NOT NULL FROM users WHERE id = ?").param(me).query(Boolean.class).single();
        jdbc.sql("UPDATE users SET cashier_pin_hash = ?, cashier_pin_set_at = ? WHERE id = ?")
            .params(encoder.encode(pin), Times.now(), me).update();
        attempts.remove(me);
        audit.log("auth", had ? "Đổi mã PIN thu ngân" : "Đặt mã PIN thu ngân", null, "users", me);
        return mine();
    }

    @Transactional
    public MyPin removeMine(RemovePinInput in) {
        long me = applicableMe();
        var v = new ValidationException.Collector();
        checkPassword(me, in == null ? null : in.currentPassword(), v);
        v.throwIfAny();
        jdbc.sql("UPDATE users SET cashier_pin_hash = NULL, cashier_pin_set_at = NULL WHERE id = ?").param(me).update();
        audit.log("auth", "Xóa mã PIN thu ngân", null, "users", me);
        return mine();
    }

    private long applicableMe() {
        if (!mine().applicable()) throw new BusinessException("Chỉ tài khoản thu ngân riêng mới đặt được mã PIN");
        return currentUser.get().id();
    }

    private void checkPassword(long userId, String password, ValidationException.Collector v) {
        String hash = jdbc.sql("SELECT password_hash FROM users WHERE id = ?").param(userId).query(String.class).single();
        if (password == null || password.isEmpty()) v.add("currentPassword", "Vui lòng nhập mật khẩu đăng nhập");
        else if (!encoder.matches(password, hash)) v.add("currentPassword", "Mật khẩu không đúng");
    }

    /* ------------------------------------------------------------------ Kiểm tra tại máy quầy */

    /**
     * Gọi sau khi đã chắc cashierId là thu ngân hợp lệ. Tắt cấu hình thì bỏ qua. Lỗi ở ô cashierPin (422);
     * sai quá {@value #MAX_FAILURES} lần thì 429 trong {@link #LOCK_TIME}.
     */
    void verify(long cashierId, String rawPin) {
        if (!required()) return;
        long blocked = minutesBlocked(cashierId);
        if (blocked > 0) {
            throw new BusinessException("Nhập sai mã PIN của thu ngân này quá nhiều lần. Thử lại sau " + blocked + " phút.",
                HttpStatus.TOO_MANY_REQUESTS);
        }
        String hash = jdbc.sql("SELECT cashier_pin_hash FROM users WHERE id = ?").param(cashierId).query(String.class)
            .optional().orElse(null);
        if (hash == null) {
            throw new ValidationException(Map.of("cashierPin",
                "Thu ngân này chưa đặt mã PIN (Cổng nhân viên → Hồ sơ → Mã PIN đứng quầy)"));
        }
        String pin = Vi.trim(rawPin);
        if (pin.isEmpty()) throw new ValidationException(Map.of("cashierPin", "Nhập mã PIN 4 số của bạn"));
        if (PIN.matcher(pin).matches() && encoder.matches(pin, hash)) {
            attempts.remove(cashierId);
            return;
        }
        int left = failed(cashierId);
        throw new ValidationException(Map.of("cashierPin", left > 0
            ? "Mã PIN không đúng (còn " + left + " lần thử)"
            : "Mã PIN không đúng. Đã tạm chặn " + LOCK_TIME.toMinutes() + " phút."));
    }

    private long minutesBlocked(long key) {
        Attempt a = attempts.get(key);
        if (a == null || a.lockedUntil() == null) return 0;
        Duration left = Duration.between(Instant.now(), a.lockedUntil());
        if (left.isNegative() || left.isZero()) {
            attempts.remove(key);
            return 0;
        }
        return Math.max(1, (left.toSeconds() + 59) / 60);
    }

    private int failed(long key) {
        Attempt a = attempts.compute(key, (k, old) -> {
            int failures = (old == null ? 0 : old.failures()) + 1;
            return failures >= MAX_FAILURES ? new Attempt(MAX_FAILURES, Instant.now().plus(LOCK_TIME)) : new Attempt(failures, null);
        });
        return a.lockedUntil() != null ? 0 : MAX_FAILURES - a.failures();
    }
}
