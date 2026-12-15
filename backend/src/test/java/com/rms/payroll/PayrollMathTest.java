package com.rms.payroll;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** Tính lương: giờ × lương giờ (làm tròn đồng) + lương cơ bản + phụ cấp − khấu trừ, không âm. */
class PayrollMathTest {

    @Test
    @DisplayName("Thực lãnh = giờ × lương giờ + cơ bản + phụ cấp − khấu trừ")
    void net() {
        assertEquals(1_465_000, PayrollService.net(40.5, 30_000, 0, 300_000, 50_000));
        assertEquals(5_900_000, PayrollService.net(0, 30_000, 6_000_000, 0, 100_000));
        assertEquals(74_999, PayrollService.net(2.25, 33_333, 0, 0, 0));
        assertEquals(75_000, PayrollService.net(2.5, 30_000, 0, 0, 0));
    }

    @Test
    @DisplayName("Khấu trừ lớn hơn lương thì thực lãnh là 0, không âm")
    void netNeverNegative() {
        assertEquals(0, PayrollService.net(1, 30_000, 0, 0, 100_000));
        assertEquals(0, PayrollService.net(0, 30_000, 0, 0, 1));
    }

    @Test
    @DisplayName("Số giờ làm tròn 2 số lẻ kiểu HALF_UP")
    void round2() {
        assertEquals(7.33, AttendanceService.round2(440 / 60.0));
        assertEquals(1.01, AttendanceService.round2(1.005));
        assertEquals(8.0, AttendanceService.round2(480 / 60.0));
        assertEquals(0.0, AttendanceService.round2(0));
    }
}
