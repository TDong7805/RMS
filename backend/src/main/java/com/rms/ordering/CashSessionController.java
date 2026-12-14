package com.rms.ordering;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * V40 — Kết ca, kiểm két (màn quầy thu ngân):
 *   GET  /api/thu-ngan/cash-sessions/current        ca đang mở (hoặc null), gợi ý tiền đầu ca, tiền mặt thu ngoài ca hôm nay
 *   POST /api/thu-ngan/cash-sessions                {openingCash, note, cashierId}  mở ca
 *   POST /api/thu-ngan/cash-sessions/{id}/close     {countedCash, note, cashierId}  kết ca (lệch thì bắt buộc lý do)
 *   GET  /api/thu-ngan/cash-sessions?from=&to=         danh sách theo ngày mở ca (tối đa 62 ngày)
 *   GET  /api/thu-ngan/cash-sessions/{id}           chi tiết + các khoản thu tiền mặt
 * Quản lý xem được hai GET danh sách / chi tiết (SecurityConfig, #13).
 */
@RestController
public class CashSessionController {
    private final CashSessionService service;

    public CashSessionController(CashSessionService service) {
        this.service = service;
    }

    @GetMapping("/api/thu-ngan/cash-sessions/current")
    public CashSessionService.Current current() {
        return service.current();
    }

    @GetMapping("/api/thu-ngan/cash-sessions")
    public CashSessionService.ListResponse list(@RequestParam(required = false) String from, @RequestParam(required = false) String to) {
        return service.list(from, to);
    }

    @GetMapping("/api/thu-ngan/cash-sessions/{id}")
    public CashSessionService.Detail get(@PathVariable String id) {
        return service.get(id);
    }

    @PostMapping("/api/thu-ngan/cash-sessions")
    public CashSessionService.Session open(@RequestBody CashSessionService.OpenInput in) {
        return service.open(in);
    }

    @PostMapping("/api/thu-ngan/cash-sessions/{id}/close")
    public CashSessionService.Session close(@PathVariable String id, @RequestBody CashSessionService.CloseInput in) {
        return service.close(id, in);
    }
}
