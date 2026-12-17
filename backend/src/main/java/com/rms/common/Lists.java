package com.rms.common;

import java.util.List;

/** Kiểm mảng dòng trong thân request (món, nguyên liệu, khoản thu…). */
public final class Lists {
    private Lists() {}

    /**
     * {@code null} → danh sách rỗng; có phần tử {@code null} (vd. {@code "lines":[null]}) → 422 ở ô {@code field.i}
     * thay vì để vòng lặp phía sau ném NullPointerException thành 500 (BUG-013).
     */
    public static <T> List<T> rows(List<T> list, String field) {
        if (list == null) return List.of();
        for (int i = 0; i < list.size(); i++) {
            if (list.get(i) == null) throw new ValidationException(field + "." + i, "Dòng không hợp lệ");
        }
        return list;
    }
}
