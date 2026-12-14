package com.rms.ordering;

import com.rms.ordering.DiscountApprovalService.Policy;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * V42 — Cấu hình hệ thống → Thanh toán → Giảm giá tại quầy (chỉ Quản lý, thuộc khối /api/settings):
 * GET  /api/settings/discount                  mức % thu ngân tự giảm + mã duyệt của Quản lý đang đăng nhập đã đặt chưa
 * PUT  /api/settings/discount                  {cashierMaxPercent}
 * PUT  /api/settings/discount/my-code          {currentPassword, code, confirmCode} — đặt / đổi mã duyệt 6 số của mình
 * POST /api/settings/discount/my-code/remove   {currentPassword}
 */
@RestController
public class DiscountApprovalController {
    private final DiscountApprovalService service;

    public DiscountApprovalController(DiscountApprovalService service) {
        this.service = service;
    }

    @GetMapping("/api/settings/discount")
    public Policy get() {
        return service.policy();
    }

    @PutMapping("/api/settings/discount")
    public Policy update(@RequestBody DiscountApprovalService.PolicyInput in) {
        return service.updatePolicy(in);
    }

    @PutMapping("/api/settings/discount/my-code")
    public Policy setMyCode(@RequestBody DiscountApprovalService.SetCodeInput in) {
        return service.setMyCode(in);
    }

    @PostMapping("/api/settings/discount/my-code/remove")
    public Policy removeMyCode(@RequestBody DiscountApprovalService.RemoveCodeInput in) {
        return service.removeMyCode(in);
    }
}
