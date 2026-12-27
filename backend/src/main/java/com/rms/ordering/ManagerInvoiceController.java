package com.rms.ordering;

import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Việc của Quản lý trên hóa đơn (/api/** chỉ dành cho Quản lý — SecurityConfig):
 * POST /api/quan-ly/hoa-don/{id}/giam-gia   giảm giá hóa đơn CHƯA thanh toán.
 * Hóa đơn đã thanh toán là bước cuối: không sửa, không hủy (đặc tả UC-TN-08). API hủy hóa đơn đã thanh toán (KT-03) đã gỡ
 * ngày 19/12/2026 để đúng đặc tả.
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
}
