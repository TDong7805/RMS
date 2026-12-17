package com.rms.ordering;

import com.rms.ordering.OrderCore.OrderView;
import com.rms.ordering.QrOrderingService.Menu;
import com.rms.ordering.QrOrderingService.SendInput;
import com.rms.ordering.QrOrderingService.TableInfo;
import com.rms.website.PublicRateLimiter;
import java.util.Collections;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Trang đặt món của khách — API CÔNG KHAI (không đăng nhập), nhận diện bàn bằng mã QR:
 * GET  /api/public/qr/{token}                     thông tin bàn, nhà hàng, đang trong giờ phục vụ, đơn đang mở (nếu có)
 * GET  /api/public/qr/{token}/menu                thực đơn (món đang bán, cờ tạm hết, món bán chạy 7 ngày)
 * GET  /api/public/qr/{token}/order               {order: đơn đang mở | null}
 * POST /api/public/qr/{token}/orders              gửi giỏ món {items: [{dishId, qty, note}]}
 * POST /api/public/qr/{token}/items/{id}/cancel   hủy món còn Chờ chế biến
 * POST /api/public/qr/{token}/messages          nhắn nhà hàng {text} | bàn chưa mở: {openTable: true} (V37)
 * POST /api/public/qr/{token}/messages/read     khách đã xem tin của nhà hàng
 * POST /api/public/qr/{token}/payment-request   yêu cầu thanh toán {method: cash|card|transfer, vatCompany, vatTaxCode}
 * POST /api/public/qr/{token}/requests/{id}/cancel  khách hủy yêu cầu thanh toán còn Mới
 * GET  /api/public/qr/{token}/stream             SSE: báo khi đơn của bàn thay đổi
 * GET  /api/public/qr/{token}/assistant          trợ lý gọi món: tên, ảnh, lời chào, câu gợi ý, đang bật (Quản lý Chatbot)
 * POST /api/public/qr/{token}/assistant          hỏi trợ lý (dựa trên luật) {message, history, shown, cart}
 *
 * V39 (KT-14): khi bật "Khách nhập mã bàn", các lệnh POST gửi món / hủy món / nhắn / yêu cầu & hủy thanh toán phải kèm header
 * X-Table-Code = mã 4 số của lượt khách (TableCodeGuard). Thiếu / sai → 403; đoán quá nhiều → 429. TableInfo.tableCodeRequired
 * báo trước cho trang khách để hỏi mã.
 */
@RestController
public class QrOrderingController {
    private final QrOrderingService service;
    private final LiveEvents live;
    private final MenuAssistant assistant;
    private final TableCodeGuard tableCodes;
    private final PublicRateLimiter limiter;

    public QrOrderingController(QrOrderingService service, LiveEvents live, MenuAssistant assistant, TableCodeGuard tableCodes,
                                PublicRateLimiter limiter) {
        this.tableCodes = tableCodes;
        this.limiter = limiter;
        this.service = service;
        this.live = live;
        this.assistant = assistant;
    }

    @GetMapping("/api/public/qr/{token}/assistant")
    public MenuAssistant.Intro assistantIntro(@PathVariable String token) {
        return assistant.intro(token);
    }

    @PostMapping("/api/public/qr/{token}/assistant")
    public MenuAssistant.Reply assistant(@PathVariable String token, @RequestBody MenuAssistant.Ask in) {
        limiter.checkTableChat(token); // BUG-011: chống hỏi dồn dập (theo bàn, không theo IP)
        return assistant.reply(token, in);
    }

    @GetMapping("/api/public/qr/{token}")
    public TableInfo info(@PathVariable String token) {
        return service.info(token);
    }

    @GetMapping("/api/public/qr/{token}/menu")
    public Menu menu(@PathVariable String token) {
        return service.menu(token);
    }

    @GetMapping("/api/public/qr/{token}/order")
    public Map<String, OrderView> order(@PathVariable String token) {
        return Collections.singletonMap("order", service.currentOrder(token));
    }

    @PostMapping("/api/public/qr/{token}/orders")
    public OrderView send(@PathVariable String token, @RequestBody SendInput in,
                          @RequestHeader(value = TableCodeGuard.HEADER, required = false) String code, HttpServletRequest req) {
        guard(token, code, req);
        return service.send(token, in);
    }

    @PostMapping("/api/public/qr/{token}/items/{id}/cancel")
    public OrderView cancel(@PathVariable String token, @PathVariable String id,
                            @RequestHeader(value = TableCodeGuard.HEADER, required = false) String code, HttpServletRequest req) {
        guard(token, code, req);
        return service.cancelItem(token, id);
    }

    @PostMapping("/api/public/qr/{token}/messages")
    public TableInfo sendMessage(@PathVariable String token, @RequestBody TableMessageService.SendInput in,
                                 @RequestHeader(value = TableCodeGuard.HEADER, required = false) String code, HttpServletRequest req) {
        guard(token, code, req);
        return service.sendMessage(token, in);
    }

    @PostMapping("/api/public/qr/{token}/messages/read")
    public TableInfo readMessages(@PathVariable String token) {
        return service.readMessages(token);
    }

    @PostMapping("/api/public/qr/{token}/payment-request")
    public TableInfo requestPayment(@PathVariable String token, @RequestBody ServiceRequestService.PaymentInput in,
                                    @RequestHeader(value = TableCodeGuard.HEADER, required = false) String code, HttpServletRequest req) {
        guard(token, code, req);
        return service.requestPayment(token, in);
    }

    @PostMapping("/api/public/qr/{token}/requests/{id}/cancel")
    public TableInfo cancelRequest(@PathVariable String token, @PathVariable String id,
                                   @RequestHeader(value = TableCodeGuard.HEADER, required = false) String code, HttpServletRequest req) {
        guard(token, code, req);
        return service.cancelRequest(token, id);
    }

    /** Kiểm mã bàn của lượt khách (chỉ khi đã bật cấu hình và bàn đang có đơn mở). IP lấy như AuditService (proxy tin cậy). */
    private void guard(String token, String code, HttpServletRequest req) {
        tableCodes.check(service.table(token), code, req.getRemoteAddr());
    }

    @GetMapping(value = "/api/public/qr/{token}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(@PathVariable String token) {
        return live.subscribe(LiveEvents.table(service.table(token).id()));
    }
}
