package com.rms.ordering;

import com.rms.ordering.CashierPinService.MyPin;
import com.rms.ordering.CashierPinService.Policy;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * V43 — Mã PIN người đứng máy.
 * Quản lý (khối /api/settings, Cấu hình hệ thống → Thanh toán):
 *   GET  /api/settings/cashier-pin                 bật / tắt + danh sách thu ngân đã đặt PIN chưa
 *   PUT  /api/settings/cashier-pin                 {required}
 *   POST /api/settings/cashier-pin/{userId}/clear  xóa PIN của một thu ngân
 * Thu ngân (tài khoản riêng, khối /api/toi — Cổng nhân viên → Hồ sơ):
 *   GET  /api/toi/pin
 *   PUT  /api/toi/pin          {currentPassword, pin, confirmPin}
 *   POST /api/toi/pin/remove   {currentPassword}
 */
@RestController
public class CashierPinController {
    private final CashierPinService service;

    public CashierPinController(CashierPinService service) {
        this.service = service;
    }

    @GetMapping("/api/settings/cashier-pin")
    public Policy policy() {
        return service.policy();
    }

    @PutMapping("/api/settings/cashier-pin")
    public Policy update(@RequestBody CashierPinService.PolicyInput in) {
        return service.updatePolicy(in);
    }

    @PostMapping("/api/settings/cashier-pin/{userId}/clear")
    public Policy clear(@PathVariable String userId) {
        return service.clearPin(userId);
    }

    @GetMapping("/api/toi/pin")
    public MyPin mine() {
        return service.mine();
    }

    @PutMapping("/api/toi/pin")
    public MyPin setMine(@RequestBody CashierPinService.SetPinInput in) {
        return service.setMine(in);
    }

    @PostMapping("/api/toi/pin/remove")
    public MyPin removeMine(@RequestBody CashierPinService.RemovePinInput in) {
        return service.removeMine(in);
    }
}
