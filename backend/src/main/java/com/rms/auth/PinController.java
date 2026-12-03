package com.rms.auth;

import com.rms.audit.AuditService;
import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Mã PIN của chính mình (đợt Thu ngân 04/12/2026), đặt ở trang Đổi mật khẩu. Nằm dưới /api/auth/** để mọi tài khoản
 * đã đăng nhập (thu ngân, quản lý…) đều dùng được.
 *   GET /api/auth/pin  → { hasPin }
 *   PUT /api/auth/pin  { currentPassword, pin }
 */
@RestController
@RequestMapping("/api/auth/pin")
public class PinController {
    public record SetPin(String currentPassword, String pin) {}

    private final PinService pins;
    private final CurrentUserService currentUser;
    private final AuditService audit;

    public PinController(PinService pins, CurrentUserService currentUser, AuditService audit) {
        this.pins = pins;
        this.currentUser = currentUser;
        this.audit = audit;
    }

    @GetMapping
    public Map<String, Boolean> get() {
        return Map.of("hasPin", pins.hasPin(currentUser.get().id()));
    }

    @PutMapping
    @Transactional
    public ResponseEntity<Map<String, Boolean>> set(@RequestBody SetPin body) {
        if (currentUser.isSharedScreen()) throw new BusinessException("Màn hình dùng chung không có mã PIN riêng.");
        long me = currentUser.get().id();
        pins.set(me, body.currentPassword(), body.pin());
        audit.log("auth", "Đặt mã PIN", null, "users", me);
        return ResponseEntity.ok(Map.of("hasPin", true));
    }
}
