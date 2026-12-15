package com.rms.ordering;

/**
 * Các phép tính tiền thuần của hóa đơn (không đụng CSDL), tách riêng để kiểm thử đơn vị (JUnit).
 * Tiền là số nguyên đồng (long).
 */
final class InvoiceMath {
    private InvoiceMath() {}

    /** KT-08: số tiền thu ngân được tự giảm = tạm tính × % cấu hình, làm tròn XUỐNG đến đồng. */
    static long maxCashierDiscount(long subtotal, int percent) {
        return subtotal * percent / 100;
    }

    /** Tổng cộng = tạm tính − giảm giá + thuế. */
    static long total(long subtotal, long discount, long tax) {
        return subtotal - discount + tax;
    }

    /** Phần trăm giảm hiển thị trong nhật ký / thông báo (làm tròn gần nhất); tạm tính 0 → 0%. */
    static long discountPercent(long discount, long subtotal) {
        return subtotal == 0 ? 0 : Math.round(discount * 100.0 / subtotal);
    }

    /** KT-08: tiền VAT đã nằm trong tổng khi giá bán đã gồm VAT x% (x ≤ 0 → không in dòng VAT). */
    static long vatIncluded(long total, int vatPercent) {
        return vatPercent <= 0 ? 0 : Math.round(total * vatPercent / (100.0 + vatPercent));
    }
}
