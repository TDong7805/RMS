package com.rms.ordering;

import com.rms.audit.AuditService;
import com.rms.auth.PinService;
import com.rms.common.CurrentUserService;
import com.rms.common.CurrentUserService.Operator;
import com.rms.common.Ids;
import com.rms.common.ValidationException;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Người đứng máy ở màn thu ngân dùng chung (đợt Thu ngân 04/12/2026). /api/thu-ngan/** chỉ màn dùng chung gọi được.
 *   GET    /api/thu-ngan/operators  thu ngân (tài khoản riêng, đang hoạt động, đã đặt PIN) để chọn
 *   GET    /api/thu-ngan/operator   người đang đứng máy | null
 *   POST   /api/thu-ngan/operator   { userId, pin } chọn người
 *   DELETE /api/thu-ngan/operator   rời máy (đổi người)
 *   GET    /api/thu-ngan/managers   quản lý đã đặt PIN (để duyệt tại quầy)
 */
@RestController
@RequestMapping("/api/thu-ngan")
public class OperatorController {
    public record Person(String id, String fullName) {}
    public record Choose(String userId, String pin) {}

    private final JdbcClient jdbc;
    private final PinService pins;
    private final CurrentUserService currentUser;
    private final AuditService audit;

    public OperatorController(JdbcClient jdbc, PinService pins, CurrentUserService currentUser, AuditService audit) {
        this.jdbc = jdbc;
        this.pins = pins;
        this.currentUser = currentUser;
        this.audit = audit;
    }

    private List<Person> people(String role, boolean ownAccount) {
        return jdbc.sql("""
                SELECT u.id, u.full_name FROM users u JOIN roles r ON r.id = u.role_id
                WHERE r.code = ? AND u.status = 'active' AND u.deleted_at IS NULL AND u.pin_hash IS NOT NULL
                  AND (? = 0 OR u.shared_screen = 0)
                ORDER BY u.full_name
                """).params(role, ownAccount ? 1 : 0)
            .query((rs, n) -> new Person(Ids.str(rs.getLong("id")), rs.getString("full_name"))).list();
    }

    @GetMapping("/operators")
    public List<Person> operators() {
        return people("cashier", true);
    }

    @GetMapping("/managers")
    public List<Person> managers() {
        return people("manager", false);
    }

    @GetMapping("/operator")
    public ResponseEntity<Person> current() {
        Operator op = currentUser.operator();
        return ResponseEntity.ok(op == null ? null : new Person(Ids.str(op.id()), op.fullName()));
    }

    @PostMapping("/operator")
    @Transactional
    public Person choose(@RequestBody Choose body) {
        Long id = Ids.parseOrNull(body.userId());
        var row = id == null ? null : jdbc.sql("""
                SELECT u.username, u.full_name FROM users u JOIN roles r ON r.id = u.role_id
                WHERE u.id = ? AND r.code = 'cashier' AND u.shared_screen = 0 AND u.status = 'active' AND u.deleted_at IS NULL
                """).param(id).query((rs, n) -> new Operator(id, rs.getString("username"), rs.getString("full_name"))).optional().orElse(null);
        if (row == null) throw new ValidationException("userId", "Chọn thu ngân đứng máy");
        pins.verify(id, body.pin(), "pin");
        currentUser.setOperator(row);
        audit.log("cashier", "Nhận máy", row.fullName() + " đứng máy thu ngân", "users", id);
        return new Person(Ids.str(id), row.fullName());
    }

    @DeleteMapping("/operator")
    public ResponseEntity<Void> leave() {
        Operator op = currentUser.operator();
        if (op != null) {
            audit.log("cashier", "Rời máy", op.fullName() + " rời máy thu ngân", "users", op.id());
            currentUser.setOperator(null);
        }
        return ResponseEntity.noContent().build();
    }
}
