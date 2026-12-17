package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.common.AttemptGuard;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.SystemSettings;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * V42 — Duyệt giảm giá lớn bằng mã của Quản lý.
 * <ul>
 *   <li>Thu ngân tự giảm tối đa {@value InvoiceService#CASHIER_MAX_DISCOUNT_KEY} (% tạm tính, mặc định 10).</li>
 *   <li>Giảm nhiều hơn: một Quản lý nhập mã duyệt 6 số của mình ngay trên máy quầy. Hệ thống so với bản băm của
 *       mọi Quản lý đang hoạt động để biết ai duyệt (mã của các Quản lý không được trùng nhau).</li>
 *   <li>Nhập sai {@value #MAX_FAILURES} lần liên tiếp trên cùng tài khoản thu ngân thì tạm chặn {@link #LOCK_TIME}.
 *       Bộ đếm lưu trong bộ nhớ ({@link AttemptGuard}), lần thử được giữ chỗ trước khi so mã (BUG-004).</li>
 * </ul>
 */
@Service
public class DiscountApprovalService {
    static final int MAX_FAILURES = 5;
    static final Duration LOCK_TIME = Duration.ofMinutes(10);
    private static final Pattern CODE = Pattern.compile("^\\d{6}$");

    /** Cấu hình hệ thống → Thanh toán → Giảm giá tại quầy. */
    public record Policy(int cashierMaxPercent, boolean myCodeSet, String myCodeSetAt, int managersWithCode) {}

    public record PolicyInput(Integer cashierMaxPercent) {}

    public record SetCodeInput(String currentPassword, String code, String confirmCode) {}

    public record RemoveCodeInput(String currentPassword) {}

    /** Quản lý đã duyệt. */
    record Approver(long id, String name) {}


    private final JdbcClient jdbc;
    private final PasswordEncoder encoder;
    private final SystemSettings settings;
    private final AuditService audit;
    private final CurrentUserService currentUser;
    private final AttemptGuard<Long> attempts = new AttemptGuard<>(MAX_FAILURES, LOCK_TIME, Duration.ofMinutes(30));

    public DiscountApprovalService(JdbcClient jdbc, PasswordEncoder encoder, SystemSettings settings, AuditService audit,
                                   CurrentUserService currentUser) {
        this.jdbc = jdbc;
        this.encoder = encoder;
        this.settings = settings;
        this.audit = audit;
        this.currentUser = currentUser;
    }

    /** % tạm tính thu ngân được tự giảm (0–100). */
    int cashierMaxPercent() {
        return Math.max(0, Math.min(100, settings.integer(InvoiceService.CASHIER_MAX_DISCOUNT_KEY, 10)));
    }

    /* ------------------------------------------------------------------ Cấu hình (Quản lý) */

    public Policy policy() {
        long me = currentUser.get().id();
        var mine = jdbc.sql("SELECT approval_code_set_at FROM users WHERE id = ? AND approval_code_hash IS NOT NULL")
            .param(me).query((rs, n) -> Times.iso(com.rms.common.Db.dateTime(rs, "approval_code_set_at"))).optional();
        int count = jdbc.sql("""
                SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id
                WHERE r.code = 'manager' AND u.status = 'active' AND u.deleted_at IS NULL AND u.approval_code_hash IS NOT NULL
                """).query(Integer.class).single();
        return new Policy(cashierMaxPercent(), mine.isPresent(), mine.orElse(null), count);
    }

    @Transactional
    public Policy updatePolicy(PolicyInput in) {
        Integer pct = in == null ? null : in.cashierMaxPercent();
        if (pct == null || pct < 0 || pct > 100) {
            throw new ValidationException(Map.of("cashierMaxPercent", "Nhập số phần trăm từ 0 đến 100"));
        }
        int old = cashierMaxPercent();
        settings.put(InvoiceService.CASHIER_MAX_DISCOUNT_KEY, String.valueOf(pct), "number", currentUser.get().id());
        if (old != pct) audit.log("settings", "Cập nhật mức giảm giá của thu ngân", old + "% → " + pct + "%");
        return policy();
    }

    @Transactional
    public Policy setMyCode(SetCodeInput in) {
        long me = currentUser.get().id();
        String code = Vi.trim(in == null ? null : in.code());
        String confirm = Vi.trim(in == null ? null : in.confirmCode());
        var v = new ValidationException.Collector();
        checkPassword(me, in == null ? null : in.currentPassword(), v);
        if (!CODE.matcher(code).matches()) v.add("code", "Mã duyệt gồm đúng 6 chữ số");
        else if (tooSimple(code)) v.add("code", "Mã quá dễ đoán (số lặp lại hoặc liên tiếp), chọn mã khác");
        if (confirm.isEmpty()) v.add("confirmCode", "Vui lòng nhập lại mã");
        else if (!confirm.equals(code)) v.add("confirmCode", "Mã nhập lại không khớp");
        v.throwIfAny();
        boolean had = jdbc.sql("SELECT approval_code_hash IS NOT NULL FROM users WHERE id = ?").param(me).query(Boolean.class).single();
        jdbc.sql("UPDATE users SET approval_code_hash = ?, approval_code_set_at = ? WHERE id = ?")
            .params(encoder.encode(code), Times.now(), me).update();
        audit.log("auth", had ? "Đổi mã duyệt giảm giá" : "Đặt mã duyệt giảm giá", null, "users", me);
        return policy();
    }

    @Transactional
    public Policy removeMyCode(RemoveCodeInput in) {
        long me = currentUser.get().id();
        var v = new ValidationException.Collector();
        checkPassword(me, in == null ? null : in.currentPassword(), v);
        v.throwIfAny();
        jdbc.sql("UPDATE users SET approval_code_hash = NULL, approval_code_set_at = NULL WHERE id = ?").param(me).update();
        audit.log("auth", "Xóa mã duyệt giảm giá", null, "users", me);
        return policy();
    }

    private void checkPassword(long userId, String password, ValidationException.Collector v) {
        String hash = jdbc.sql("SELECT password_hash FROM users WHERE id = ?").param(userId).query(String.class).single();
        if (password == null || password.isEmpty()) v.add("currentPassword", "Vui lòng nhập mật khẩu đăng nhập");
        else if (!encoder.matches(password, hash)) v.add("currentPassword", "Mật khẩu không đúng");
    }

    /** 6 số giống nhau, hoặc tăng / giảm liên tiếp (123456, 987654). */
    static boolean tooSimple(String code) {
        boolean same = true, up = true, down = true;
        for (int i = 1; i < code.length(); i++) {
            int d = code.charAt(i) - code.charAt(i - 1);
            same &= d == 0;
            up &= d == 1;
            down &= d == -1;
        }
        return same || up || down;
    }

    private record ManagerHash(long id, String name, String hash) {}

    private List<ManagerHash> managerHashes() {
        return jdbc.sql("""
                SELECT u.id, u.full_name, u.approval_code_hash FROM users u JOIN roles r ON r.id = u.role_id
                WHERE r.code = 'manager' AND u.status = 'active' AND u.deleted_at IS NULL AND u.approval_code_hash IS NOT NULL
                """).query((rs, n) -> new ManagerHash(rs.getLong(1), Vi.trim(rs.getString(2)), rs.getString(3))).list();
    }

    /* ------------------------------------------------------------------ Duyệt tại quầy */

    /**
     * Kiểm tra mã duyệt do thu ngân gửi kèm. Sai thì ném 422 ở ô approvalCode (kèm số lần còn lại);
     * sai quá {@value #MAX_FAILURES} lần thì 429 trong {@link #LOCK_TIME}.
     */
    Approver verify(String rawCode, long maxAmount, String maxText) {
        long cashier = currentUser.get().id();
        long blocked = attempts.minutesBlocked(cashier);
        if (blocked > 0) throw blocked(blocked);
        String code = Vi.trim(rawCode);
        if (code.isEmpty()) {
            throw new ValidationException(Map.of("approvalCode",
                "Giảm quá " + maxText + " cần Quản lý nhập mã duyệt"));
        }
        List<ManagerHash> managers = managerHashes();
        if (managers.isEmpty()) {
            throw new BusinessException("Chưa Quản lý nào đặt mã duyệt (Cấu hình hệ thống → Thanh toán). "
                + "Giảm nhiều hơn " + maxText + " cần Quản lý: Xem số liệu → Hóa đơn → Giảm giá.");
        }
        // Giữ chỗ lần thử TRƯỚC khi so bcrypt (BUG-004).
        var ticket = attempts.reserve(cashier);
        if (ticket.blocked()) throw blocked(ticket.minutesBlocked());
        if (CODE.matcher(code).matches()) {
            List<ManagerHash> hit = managers.stream().filter(m -> encoder.matches(code, m.hash())).toList();
            if (!hit.isEmpty()) attempts.succeeded(cashier);
            if (hit.size() == 1) return new Approver(hit.get(0).id(), hit.get(0).name());
            if (hit.size() > 1) {
                // Lúc đặt mã không báo "trùng mã Quản lý khác" nữa (lộ mã người khác — BUG-017), nên hiếm khi hai người
                // trùng mã. Khi đó không biết ai duyệt → không nhận, nhờ Quản lý đổi mã.
                throw new BusinessException("Mã duyệt này trùng với mã của nhiều Quản lý nên không biết ai duyệt. "
                    + "Nhờ Quản lý đổi mã duyệt (Cấu hình hệ thống → Thanh toán).", HttpStatus.CONFLICT);
            }
        }
        throw new ValidationException(Map.of("approvalCode", ticket.left() > 0
            ? "Mã duyệt không đúng (còn " + ticket.left() + " lần thử)"
            : "Mã duyệt không đúng. Đã tạm chặn " + LOCK_TIME.toMinutes() + " phút."));
    }

    private static BusinessException blocked(long minutes) {
        return new BusinessException("Nhập sai mã duyệt quá nhiều lần. Thử lại sau " + minutes + " phút.", HttpStatus.TOO_MANY_REQUESTS);
    }

    @Scheduled(fixedDelay = 10 * 60 * 1000)
    public void purgeAttempts() {
        attempts.purge();
    }
}
