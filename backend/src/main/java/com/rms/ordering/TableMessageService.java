package com.rms.ordering;

import com.rms.common.BusinessException;
import com.rms.common.CurrentUserService;
import com.rms.common.Db;
import com.rms.common.Ids;
import com.rms.common.Times;
import com.rms.common.ValidationException;
import com.rms.common.Vi;
import com.rms.notification.NotificationService;
import com.rms.ordering.OrderCore.TableRow;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * "Nhắn nhà hàng" (V37, thay Gọi nhân viên): khung tin nhắn giữa bàn (trang QR) và thu ngân.
 *
 * Mỗi bàn có một khung đang mở (closed = 0). Khách chỉ gõ tự do khi bàn đang mở (có đơn); bàn chưa mở chỉ gửi được
 * dòng "Bàn nhờ mở bàn". Ngay sau tin đầu tiên của khung, nhà hàng tự trả lời. Thanh toán xong / hủy đơn / đóng bàn
 * → đóng khung; chuyển bàn → khung đi theo đơn. Tin nhắn thường không đẩy vào chuông (thu ngân thấy "Khách nhắn" trên sơ đồ);
 * riêng "Nhờ mở bàn" có thêm thông báo ở chuông của thu ngân (27/12/2026) vì khách chưa gọi món được cho tới khi có người mở bàn.
 */
@Service
public class TableMessageService {
    static final int BODY_MAX = 200;
    static final int CUSTOMER_MAX = 30;
    static final int GAP_SECONDS = 3;
    static final String OPEN_TABLE_TEXT = "Bàn nhờ mở bàn";
    static final String AUTO_TEXT = "Nhà hàng đã nhận tin, nhân viên sẽ trả lời ngay.";

    /** sender: customer | staff | auto | system. read = bên kia đã xem. */
    public record Message(String id, String sender, String body, String staffName, String createdAt, boolean read) {}

    /** Khung tin nhắn của khách: canType = bàn đang mở (gõ tự do); chưa mở chỉ có nút "Nhờ mở bàn". */
    public record CustomerChat(List<Message> messages, int unread, boolean canType, int left) {}

    /** Khung tin nhắn của một bàn cho thu ngân. */
    public record StaffChat(String tableId, String tableCode, String areaName, List<Message> messages, int unread) {}

    /** Một bàn có khung tin nhắn đang mở (tab Yêu cầu của thu ngân). */
    public record Thread(String tableId, String tableCode, String areaName, String lastBody, String lastSender,
                         String lastAt, int unread) {}

    public record SendInput(String text, Boolean openTable) {}

    private final JdbcClient jdbc;
    private final OrderCore core;
    private final LiveEvents live;
    private final CurrentUserService currentUser;
    private final NotificationService notifications;

    public TableMessageService(JdbcClient jdbc, OrderCore core, LiveEvents live, CurrentUserService currentUser,
                               NotificationService notifications) {
        this.notifications = notifications;
        this.jdbc = jdbc;
        this.core = core;
        this.live = live;
        this.currentUser = currentUser;
    }

    private static String iso(LocalDateTime t) {
        return t == null ? null : Times.iso(t);
    }

    private List<Message> thread(long tableId) {
        return jdbc.sql("""
                SELECT m.id, m.sender, m.body, m.created_at, m.read_at, u.full_name
                FROM table_messages m LEFT JOIN users u ON u.id = m.staff_id
                WHERE m.table_id = ? AND m.closed = 0 ORDER BY m.id
                """).param(tableId)
            .query((rs, n) -> new Message(Ids.str(rs.getLong("id")), rs.getString("sender"), rs.getString("body"),
                rs.getString("full_name"), iso(Db.dateTime(rs, "created_at")), rs.getObject("read_at") != null))
            .list();
    }

    private void insert(long tableId, String sender, String body, Long staffId, LocalDateTime readAt) {
        Long orderId = core.openOrderId(tableId).orElse(null);
        jdbc.sql("INSERT INTO table_messages (table_id, order_id, sender, body, staff_id, created_at, read_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .params(tableId, orderId, sender, body, staffId, Times.now(), readAt).update();
    }

    /* ------------------------------------------------------------------ Khách (trang QR) */

    public CustomerChat forCustomer(long tableId) {
        List<Message> msgs = thread(tableId);
        int unread = (int) msgs.stream().filter(m -> ("staff".equals(m.sender()) || "auto".equals(m.sender())) && !m.read()).count();
        int sent = (int) msgs.stream().filter(m -> "customer".equals(m.sender())).count();
        return new CustomerChat(msgs, unread, core.openOrderId(tableId).isPresent(), Math.max(0, CUSTOMER_MAX - sent));
    }

    @Transactional
    public void sendByCustomer(TableRow t, SendInput in) {
        core.lockTable(t.id());
        boolean open = core.openOrderId(t.id()).isPresent();
        boolean openTable = Boolean.TRUE.equals(in.openTable());
        String body;
        if (open && !openTable) {
            body = Vi.collapse(in.text());
            if (body.isEmpty()) throw new ValidationException("text", "Vui lòng nhập tin nhắn");
            if (body.length() > BODY_MAX) throw new ValidationException("text", "Tin nhắn tối đa " + BODY_MAX + " ký tự");
        } else if (open) {
            throw new BusinessException("Bàn đã được mở, bạn có thể gọi món ngay");
        } else if (!openTable) {
            throw new BusinessException("Bàn chưa mở. Bấm \"Nhờ mở bàn\" để nhân viên đến mở bàn.");
        } else {
            body = OPEN_TABLE_TEXT;
            boolean waiting = jdbc.sql("SELECT COUNT(*) FROM table_messages WHERE table_id = ? AND closed = 0 AND sender = 'customer' AND body = ? AND read_at IS NULL")
                .params(t.id(), OPEN_TABLE_TEXT).query(Integer.class).single() > 0;
            if (waiting) throw new BusinessException("Đã nhờ mở bàn, nhân viên sẽ đến ngay");
        }
        int sent = jdbc.sql("SELECT COUNT(*) FROM table_messages WHERE table_id = ? AND closed = 0 AND sender = 'customer'")
            .param(t.id()).query(Integer.class).single();
        LocalDateTime last = jdbc.sql("SELECT MAX(created_at) AS last_at FROM table_messages WHERE table_id = ? AND closed = 0 AND sender = 'customer'")
            .param(t.id()).query((rs, n) -> Db.dateTime(rs, "last_at")).optional().orElse(null);
        if (sent >= CUSTOMER_MAX) {
            throw new BusinessException("Bàn đã gửi tối đa " + CUSTOMER_MAX + " tin. Vui lòng gọi nhân viên gần nhất.");
        }
        if (last != null && last.plusSeconds(GAP_SECONDS).isAfter(Times.now())) {
            throw new BusinessException("Bạn gửi hơi nhanh, đợi vài giây rồi gửi tiếp nhé", HttpStatus.TOO_MANY_REQUESTS);
        }
        insert(t.id(), "customer", body, null, null);
        boolean replied = jdbc.sql("SELECT COUNT(*) FROM table_messages WHERE table_id = ? AND closed = 0 AND sender = 'auto'")
            .param(t.id()).query(Integer.class).single() > 0;
        if (!replied) insert(t.id(), "auto", AUTO_TEXT, null, null);
        if (OPEN_TABLE_TEXT.equals(body)) {
            // Mỗi lượt nhờ chỉ một thông báo: nhờ lại khi chưa ai xem đã bị chặn ở trên ("Đã nhờ mở bàn...").
            notifications.sendToRoles("service_request", "Bàn " + t.code() + " nhờ mở bàn",
                "Khách đang chờ tại bàn — mở bàn để khách gọi món", "dining_tables", t.id(), List.of("cashier"));
        }
        live.publish(LiveEvents.CASHIER, LiveEvents.table(t.id()));
    }

    /** Khách mở khung tin nhắn: tin nhân viên / tự trả lời → đã xem. */
    @Transactional
    public void readByCustomer(TableRow t) {
        int n = jdbc.sql("UPDATE table_messages SET read_at = ? WHERE table_id = ? AND closed = 0 AND sender IN ('staff','auto') AND read_at IS NULL")
            .params(Times.now(), t.id()).update();
        if (n > 0) live.publish(LiveEvents.CASHIER);
    }

    /* ------------------------------------------------------------------ Thu ngân */

    private TableRow tableRow(String idText) {
        long id = Ids.parse(idText, "Không tìm thấy bàn");
        return core.table(id);
    }

    public StaffChat forStaff(String tableIdText) {
        TableRow t = tableRow(tableIdText);
        List<Message> msgs = thread(t.id());
        int unread = (int) msgs.stream().filter(m -> "customer".equals(m.sender()) && !m.read()).count();
        return new StaffChat(Ids.str(t.id()), t.code(), t.areaName(), msgs, unread);
    }

    /** Thu ngân xem khung tin nhắn → tin của khách hiện "Đã xem". */
    @Transactional
    public StaffChat readByStaff(String tableIdText) {
        TableRow t = tableRow(tableIdText);
        int n = jdbc.sql("UPDATE table_messages SET read_at = ? WHERE table_id = ? AND closed = 0 AND sender = 'customer' AND read_at IS NULL")
            .params(Times.now(), t.id()).update();
        if (n > 0) live.publish(LiveEvents.CASHIER, LiveEvents.table(t.id()));
        return forStaff(tableIdText);
    }

    @Transactional
    public StaffChat sendByStaff(String tableIdText, SendInput in) {
        TableRow t = tableRow(tableIdText);
        String body = Vi.collapse(in.text());
        if (body.isEmpty()) throw new ValidationException("text", "Vui lòng nhập tin nhắn");
        if (body.length() > BODY_MAX) throw new ValidationException("text", "Tin nhắn tối đa " + BODY_MAX + " ký tự");
        core.lockTable(t.id());
        boolean any = jdbc.sql("SELECT COUNT(*) FROM table_messages WHERE table_id = ? AND closed = 0").param(t.id())
            .query(Integer.class).single() > 0;
        if (!any && core.openOrderId(t.id()).isEmpty()) throw new BusinessException("Bàn " + t.code() + " chưa có khách nhắn");
        LocalDateTime now = Times.now();
        jdbc.sql("UPDATE table_messages SET read_at = ? WHERE table_id = ? AND closed = 0 AND sender = 'customer' AND read_at IS NULL")
            .params(now, t.id()).update();
        insert(t.id(), "staff", body, currentUser.get().id(), null);
        live.publish(LiveEvents.CASHIER, LiveEvents.table(t.id()));
        return forStaff(tableIdText);
    }

    /** Bàn có khung tin nhắn đang mở (có tin của khách), bàn có tin chưa đọc trước, rồi tin mới nhất trước. */
    public List<Thread> threads() {
        return jdbc.sql("""
                SELECT t.id, t.code, a.name AS area_name,
                       SUM(m.sender = 'customer' AND m.read_at IS NULL) AS unread,
                       (SELECT m2.body FROM table_messages m2 WHERE m2.table_id = t.id AND m2.closed = 0 AND m2.sender <> 'auto' ORDER BY m2.id DESC LIMIT 1) AS last_body,
                       (SELECT m2.sender FROM table_messages m2 WHERE m2.table_id = t.id AND m2.closed = 0 AND m2.sender <> 'auto' ORDER BY m2.id DESC LIMIT 1) AS last_sender,
                       MAX(m.created_at) AS last_at
                FROM table_messages m JOIN dining_tables t ON t.id = m.table_id JOIN areas a ON a.id = t.area_id
                WHERE m.closed = 0
                GROUP BY t.id, t.code, a.name
                HAVING SUM(m.sender = 'customer') > 0
                ORDER BY unread > 0 DESC, last_at DESC
                """)
            .query((rs, n) -> new Thread(Ids.str(rs.getLong("id")), rs.getString("code"), rs.getString("area_name"),
                rs.getString("last_body"), rs.getString("last_sender"), iso(Db.dateTime(rs, "last_at")), rs.getInt("unread")))
            .list();
    }

    /** Số tin chưa đọc của khách theo bàn (sơ đồ thu ngân: trạng thái "Khách nhắn"). */
    public Map<Long, Integer> unreadByTable() {
        Map<Long, Integer> out = new HashMap<>();
        jdbc.sql("SELECT table_id, COUNT(*) FROM table_messages WHERE closed = 0 AND sender = 'customer' AND read_at IS NULL GROUP BY table_id")
            .query((rs, n) -> out.put(rs.getLong(1), rs.getInt(2))).list();
        return out;
    }

    /* ------------------------------------------------------------------ Dùng chung */

    /** Dòng hệ thống trong khung (vd. bàn yêu cầu thanh toán) — không tính là tin chưa đọc. */
    void system(long tableId, String body) {
        insert(tableId, "system", body, null, Times.now());
    }

    /** Thanh toán xong / hủy đơn / đóng bàn: đóng khung tin nhắn của bàn. */
    void close(long tableId) {
        jdbc.sql("UPDATE table_messages SET closed = 1 WHERE table_id = ? AND closed = 0").param(tableId).update();
    }

    /** Chuyển bàn: khung tin nhắn đang mở đi theo đơn. */
    void move(long fromTable, long toTable) {
        jdbc.sql("UPDATE table_messages SET table_id = ? WHERE table_id = ? AND closed = 0").params(toTable, fromTable).update();
    }
}
