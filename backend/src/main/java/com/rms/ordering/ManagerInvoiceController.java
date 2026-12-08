package com.rms.ordering;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * KT-03 — Quản lý hủy hóa đơn ĐÃ THANH TOÁN (thu nhầm, nhầm bàn, khách trả món…):
 * POST /api/quan-ly/hoa-don/{id}/huy   {reason}   lý do 5–300 ký tự; đơn mở lại để thu ngân lập hóa đơn đúng rồi thu lại.
 * (/api/** chỉ dành cho Quản lý — SecurityConfig. Hóa đơn chưa thanh toán thì thu ngân tự hủy ở màn thu ngân.)
 */
@RestController
public class ManagerInvoiceController {
    private final InvoiceService invoices;

    public ManagerInvoiceController(InvoiceService invoices) {
        this.invoices = invoices;
    }

    /** KT-08: Quản lý giảm giá hóa đơn chưa thanh toán (không giới hạn %, vẫn bắt buộc lý do). */
    @PostMapping("/api/quan-ly/hoa-don/{id}/giam-gia")
    public InvoiceService.Invoice discount(@PathVariable String id, @RequestBody InvoiceService.DiscountInput in) {
        return invoices.discount(id, in, true);
    }

    @PostMapping("/api/quan-ly/hoa-don/{id}/huy")
    public InvoiceService.Invoice voidPaid(@PathVariable String id, @RequestBody InvoiceService.CancelInput in) {
        return invoices.voidPaid(id, in);
    }
}
