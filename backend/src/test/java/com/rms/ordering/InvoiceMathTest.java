package com.rms.ordering;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Tiền hóa đơn: mức thu ngân tự giảm, tổng cộng, % giảm, VAT đã gồm trong giá; độ dễ đoán của mã duyệt / PIN. */
class InvoiceMathTest {

    @Test
    @DisplayName("Mức thu ngân tự giảm = tạm tính × %, làm tròn xuống đến đồng")
    void maxCashierDiscount() {
        assertEquals(123_456, InvoiceMath.maxCashierDiscount(1_234_567, 10));
        assertEquals(50_000, InvoiceMath.maxCashierDiscount(500_000, 10));
        assertEquals(0, InvoiceMath.maxCashierDiscount(500_000, 0));
        assertEquals(500_000, InvoiceMath.maxCashierDiscount(500_000, 100));
        assertEquals(0, InvoiceMath.maxCashierDiscount(0, 10));
        // 9 đ × 10% = 0,9 đ → 0 đ: không bao giờ cho giảm vượt mức vì làm tròn lên
        assertEquals(0, InvoiceMath.maxCashierDiscount(9, 10));
    }

    @Test
    @DisplayName("Tổng cộng = tạm tính − giảm giá + thuế")
    void total() {
        assertEquals(450_000, InvoiceMath.total(500_000, 50_000, 0));
        assertEquals(500_000, InvoiceMath.total(500_000, 0, 0));
        assertEquals(0, InvoiceMath.total(500_000, 500_000, 0));
        assertEquals(470_000, InvoiceMath.total(500_000, 50_000, 20_000));
    }

    @Test
    @DisplayName("% giảm trong nhật ký làm tròn gần nhất; tạm tính 0 thì 0%")
    void discountPercent() {
        assertEquals(10, InvoiceMath.discountPercent(50_000, 500_000));
        assertEquals(12, InvoiceMath.discountPercent(12_345, 100_000));
        assertEquals(13, InvoiceMath.discountPercent(125, 1_000));
        assertEquals(100, InvoiceMath.discountPercent(500_000, 500_000));
        assertEquals(0, InvoiceMath.discountPercent(0, 0));
    }

    @Test
    @DisplayName("VAT đã gồm trong giá = tổng × x ÷ (100 + x), làm tròn đồng")
    void vatIncluded() {
        assertEquals(80_000, InvoiceMath.vatIncluded(1_080_000, 8));
        assertEquals(7_407, InvoiceMath.vatIncluded(100_000, 8));
        assertEquals(9_091, InvoiceMath.vatIncluded(100_000, 10));
        assertEquals(0, InvoiceMath.vatIncluded(100_000, 0));
        assertEquals(0, InvoiceMath.vatIncluded(0, 8));
    }

    @Test
    @DisplayName("Mã duyệt / PIN dễ đoán: số lặp, tăng hoặc giảm liên tiếp")
    void tooSimple() {
        for (String c : new String[] {"000000", "777777", "123456", "987654", "1234", "4321", "9999", "0123"}) {
            assertTrue(DiscountApprovalService.tooSimple(c), c);
        }
        for (String c : new String[] {"246810", "135792", "1357", "2468", "1212", "8901", "5820"}) {
            assertFalse(DiscountApprovalService.tooSimple(c), c);
        }
    }
}
