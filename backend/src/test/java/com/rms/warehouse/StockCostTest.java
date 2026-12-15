package com.rms.warehouse;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Giá vốn bình quân khi nhập kho và tiền phiếu mua (PurchaseMath). */
class StockCostTest {
    private static BigDecimal d(String v) {
        return new BigDecimal(v);
    }

    /** So sánh theo giá trị (bỏ qua số chữ số lẻ: 110000 = 110000.00). */
    private static void same(String expected, BigDecimal actual) {
        assertEquals(0, d(expected).compareTo(actual), () -> "mong đợi " + expected + " nhưng là " + actual);
    }

    @Test
    @DisplayName("Bình quân gia quyền: (tồn × giá cũ + SL nhập × giá nhập) ÷ tổng SL")
    void movingAverage() {
        same("110000", StockLedger.movingAverage(d("10"), d("100000"), d("5"), d("130000")));
        same("10.25", StockLedger.movingAverage(d("3"), d("10"), d("1"), d("11")));
        // 60,03 ÷ 6 = 10,005 → làm tròn HALF_UP 2 số lẻ = 10,01
        same("10.01", StockLedger.movingAverage(d("3"), d("10"), d("3"), d("10.01")));
        same("250.50", StockLedger.movingAverage(d("0.5"), d("250.50"), d("1.5"), d("250.50")));
    }

    @Test
    @DisplayName("Kho đang hết hoặc chưa có giá cũ thì lấy giá nhập")
    void movingAverageEmptyStock() {
        same("130000", StockLedger.movingAverage(d("0"), d("100000"), d("5"), d("130000")));
        same("130000", StockLedger.movingAverage(d("-2"), d("100000"), d("5"), d("130000")));
        same("130000", StockLedger.movingAverage(d("4"), null, d("5"), d("130000")));
    }

    @Test
    @DisplayName("Thành tiền dòng làm tròn đồng HALF_UP")
    void lineAmount() {
        same("83333", PurchaseMath.lineAmount(d("2.5"), d("33333")));
        // 2,4999 × 33.333,4 = 83.330,17 → 83.330
        same("83330", PurchaseMath.lineAmount(d("2.4999"), d("33333.4")));
        same("1", PurchaseMath.lineAmount(d("1"), d("0.5")));
        same("0", PurchaseMath.lineAmount(null, d("1000")));
    }

    private static final List<PurchaseMath.Line> LINES = List.of(
        new PurchaseMath.Line(d("2"), d("100000")), new PurchaseMath.Line(d("3"), d("50000")));

    @Test
    @DisplayName("Tổng phiếu mua: giảm theo %, thuế trên (tạm tính − giảm), cộng chi phí khác")
    void totals() {
        PurchaseMath.Totals t = PurchaseMath.totals(LINES, d("10"), null, d("8"), d("20000"));
        same("350000", t.subtotal());
        same("35000", t.discount());
        same("25200", t.tax());
        same("20000", t.otherCost());
        same("360200", t.total());
        PurchaseMath.Totals byAmount = PurchaseMath.totals(LINES, null, d("1234.5"), d("0"), null);
        same("1235", byAmount.discount());
        same("348765", byAmount.total());
    }

    @Test
    @DisplayName("Phải trả theo hàng đã nhận: giảm giá phân bổ theo tỷ lệ, chi phí khác tính đủ")
    void payable() {
        same("263000", PurchaseMath.payable(LINES, List.of(d("1"), d("3")), d("35000"), d("8"), d("20000")));
        same("360200", PurchaseMath.payable(LINES, List.of(d("2"), d("3")), d("35000"), d("8"), d("20000")));
        same("0", PurchaseMath.payable(LINES, List.of(d("0"), d("0")), d("35000"), d("8"), d("20000")));
    }

    @Test
    @DisplayName("Đơn giá nhập kho cho 1 đơn vị kho: chia hệ số đổi, trừ giảm giá theo tỷ lệ")
    void stockUnitCost() {
        // 240.000 đ/kg, kho tính theo gam (hệ số 1000), phiếu được giảm 10%
        same("216.00", PurchaseMath.stockUnitCost(d("240000"), d("1000"), d("35000"), d("350000")));
        same("240.00", PurchaseMath.stockUnitCost(d("240000"), d("1000"), d("0"), d("0")));
    }
}
