package com.rms.common;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Bộ đếm số lần nhập sai (mật khẩu, mã PIN, mã duyệt…) trong bộ nhớ, dùng chung cho các nơi chống dò mã.
 *
 * <p>Điểm chính: <b>giữ chỗ trước khi so mã</b> ({@link #reserve}). Mỗi lần thử được tính là một lần sai ngay khi vào,
 * trong cùng một thao tác nguyên tử với việc kiểm "đang bị chặn"; so đúng thì {@link #succeeded} xóa bộ đếm.
 * Cách cũ (kiểm chặn → so bcrypt ~100ms → mới ghi sai) để lọt mọi yêu cầu gửi đồng thời trong lúc so (BUG-002, BUG-004).
 *
 * <p>Sai {@code maxFailures} lần thì chặn {@code lockTime}. Không có lần thử nào trong {@code forgetAfter} thì quên
 * bộ đếm. {@link #purge} dọn các mục đã quên / hết chặn để bộ nhớ không phình (gọi định kỳ).
 * Khởi động lại backend thì mọi bộ đếm về 0 — đủ cho một nhà hàng.
 */
public final class AttemptGuard<K> {

    /** Kết quả giữ chỗ: {@code minutesBlocked > 0} = đang bị chặn (không được thử); {@code left} = số lần còn lại nếu lần này sai. */
    public record Ticket(long minutesBlocked, int left) {
        public boolean blocked() {
            return minutesBlocked > 0;
        }
    }

    private record Entry(int failures, Instant lockedUntil, Instant lastAt) {}

    private final int maxFailures;
    private final Duration lockTime;
    private final Duration forgetAfter;
    private final Map<K, Entry> entries = new ConcurrentHashMap<>();

    public AttemptGuard(int maxFailures, Duration lockTime, Duration forgetAfter) {
        this.maxFailures = maxFailures;
        this.lockTime = lockTime;
        this.forgetAfter = forgetAfter;
    }

    /** Số phút còn bị chặn (làm tròn lên), 0 nếu không — chỉ xem, không tính lần thử. */
    public long minutesBlocked(K key) {
        Entry e = entries.get(key);
        return e == null ? 0 : minutesLeft(e, Instant.now());
    }

    /**
     * Giữ chỗ một lần thử: nếu đang chặn thì trả ticket bị chặn (không tính thêm); ngược lại tính ngay một lần sai
     * (lần thứ {@code maxFailures} bật chặn luôn). Gọi TRƯỚC khi so mã; so đúng thì gọi {@link #succeeded}.
     */
    public Ticket reserve(K key) {
        Instant now = Instant.now();
        long[] blocked = {0};
        Entry e = entries.compute(key, (k, old) -> {
            if (old != null) {
                long m = minutesLeft(old, now);
                if (m > 0) {
                    blocked[0] = m;
                    return old;
                }
                if (old.lockedUntil() != null || old.lastAt().isBefore(now.minus(forgetAfter))) old = null; // hết chặn / đã lâu
            }
            int failures = (old == null ? 0 : old.failures()) + 1;
            return new Entry(failures, failures >= maxFailures ? now.plus(lockTime) : null, now);
        });
        if (blocked[0] > 0) return new Ticket(blocked[0], 0);
        return new Ticket(0, Math.max(0, maxFailures - e.failures()));
    }

    /** Lần thử đúng: xóa bộ đếm (kể cả chặn vừa bật do chính lần giữ chỗ này). */
    public void succeeded(K key) {
        entries.remove(key);
    }

    /** Xóa bộ đếm (đổi mã, Quản lý xóa mã…). */
    public void reset(K key) {
        entries.remove(key);
    }

    /** Dọn các mục hết chặn hoặc đã lâu không thử. */
    public void purge() {
        Instant now = Instant.now();
        entries.entrySet().removeIf(x -> {
            Entry e = x.getValue();
            return e.lockedUntil() != null ? !e.lockedUntil().isAfter(now) : e.lastAt().isBefore(now.minus(forgetAfter));
        });
    }

    public Duration lockTime() {
        return lockTime;
    }

    private static long minutesLeft(Entry e, Instant now) {
        if (e.lockedUntil() == null) return 0;
        Duration left = Duration.between(now, e.lockedUntil());
        if (left.isNegative() || left.isZero()) return 0;
        return Math.max(1, (left.toSeconds() + 59) / 60);
    }
}
