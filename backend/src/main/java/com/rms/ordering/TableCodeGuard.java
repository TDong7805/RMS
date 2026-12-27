package com.rms.ordering;

import com.rms.common.BusinessException;
import com.rms.common.SystemSettings;
import com.rms.ordering.OrderCore.TableRow;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Mã bàn 4 số theo lượt khách (V39, KT-14). Mã QR dán cố định trên bàn: link hôm nay giống hệt link hôm qua, nên khi bật
 * {@code qr.require_table_code}, các thao tác ghi của khách (gửi món, hủy món, nhắn nhà hàng, yêu cầu / hủy yêu cầu thanh toán)
 * phải kèm header {@code X-Table-Code} đúng mã của đơn đang mở. Mã sinh ngẫu nhiên khi mở bàn ({@link #newCode()}), chỉ nhân viên
 * thấy (chi tiết đơn của Thu ngân / Phục vụ), không bao giờ trả về cho trang khách. Đơn đóng là mã cũ hết hiệu lực.
 *
 * Bàn chưa mở (chưa có đơn) thì không kiểm: khách vẫn nhắn "Nhờ mở bàn" được. Đơn mở từ trước V39 mà chưa có mã thì bỏ qua.
 *
 * Chặn đoán mã (chỉ 10.000 khả năng), đếm trong bộ nhớ theo cửa sổ 10 phút: mỗi IP sai tối đa 5 lần cho một bàn thì IP đó
 * bị 429 tới khi cửa sổ trôi qua. Cả bàn bị đoán sai quá 20 lần thì mỗi IP chỉ còn được sai 1 lần. Không bao giờ khóa cả
 * bàn: IP chưa đoán sai mà nhập đúng mã vẫn được nhận, để người ngoài không chặn được khách thật (BUG-005).
 * Nhập đúng thì xóa đếm của IP đó.
 */
@Component
public class TableCodeGuard {
    public static final String REQUIRE_KEY = "qr.require_table_code";
    public static final String HEADER = "X-Table-Code";
    static final int MAX_WRONG_PER_IP = 5;
    static final int MAX_WRONG_PER_TABLE = 20;
    static final long WINDOW_MS = 10 * 60_000L;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final JdbcClient jdbc;
    private final SystemSettings settings;
    private final Map<String, Deque<Long>> wrong = new ConcurrentHashMap<>();

    public TableCodeGuard(JdbcClient jdbc, SystemSettings settings) {
        this.jdbc = jdbc;
        this.settings = settings;
    }

    /** Mã mới cho lượt khách vừa mở bàn: 4 chữ số, có thể bắt đầu bằng 0. */
    public static String newCode() {
        return String.format("%04d", RANDOM.nextInt(10_000));
    }

    public boolean required() {
        return "true".equalsIgnoreCase(settings.string(REQUIRE_KEY, "false"));
    }

    /** Có cần khách nhập mã cho bàn này lúc này không (đã bật cấu hình và bàn đang có đơn mở có mã). */
    public boolean requiredFor(long tableId) {
        return required() && currentCode(tableId) != null;
    }

    /** Kiểm mã khách gửi kèm; sai / thiếu → 403, đoán quá nhiều → 429. */
    public void check(TableRow t, String given, String ip) {
        if (!required()) return;
        String expected = currentCode(t.id());
        if (expected == null) return;
        String tableKey = "t" + t.id();
        String ipKey = tableKey + "|" + (ip == null ? "?" : ip);
        long now = System.currentTimeMillis();
        int ipLimit = count(tableKey, now) >= MAX_WRONG_PER_TABLE ? 1 : MAX_WRONG_PER_IP;
        if (count(ipKey, now) >= ipLimit) {
            throw new BusinessException("Nhập sai mã bàn nhiều lần. Vui lòng thử lại sau ít phút hoặc hỏi nhân viên.",
                HttpStatus.TOO_MANY_REQUESTS);
        }
        String code = given == null ? "" : given.trim();
        if (code.isEmpty()) {
            throw new BusinessException("Vui lòng nhập mã bàn 4 số (nhân viên báo khi mở bàn).", HttpStatus.FORBIDDEN);
        }
        if (!java.security.MessageDigest.isEqual(code.getBytes(), expected.getBytes())) {
            add(ipKey, now);
            add(tableKey, now);
            // Báo số lần còn được nhập sai trên máy này (theo giới hạn đang áp cho IP: 5, hoặc 1 khi cả bàn bị đoán sai nhiều).
            int left = Math.max(0, ipLimit - count(ipKey, now));
            throw new BusinessException(left > 0
                ? "Mã bàn chưa đúng (còn " + left + " lần thử). Vui lòng kiểm tra lại hoặc hỏi nhân viên."
                : "Mã bàn chưa đúng. Bạn đã nhập sai nhiều lần, vui lòng thử lại sau " + (WINDOW_MS / 60_000)
                    + " phút hoặc hỏi nhân viên.", HttpStatus.FORBIDDEN);
        }
        wrong.remove(ipKey);
    }

    private String currentCode(long tableId) {
        var codes = jdbc.sql("SELECT table_pin FROM orders WHERE table_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1")
            .param(tableId).query((rs, n) -> rs.getString(1)).list();
        return codes.isEmpty() ? null : codes.get(0); // phần tử có thể là null (đơn mở trước V39)
    }

    private int count(String key, long now) {
        Deque<Long> q = wrong.get(key);
        if (q == null) return 0;
        synchronized (q) {
            while (!q.isEmpty() && now - q.peekFirst() > WINDOW_MS) q.pollFirst();
            if (q.isEmpty()) wrong.remove(key, q);
            return q.size();
        }
    }

    private void add(String key, long now) {
        Deque<Long> q = wrong.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (q) {
            q.addLast(now);
        }
    }
}
