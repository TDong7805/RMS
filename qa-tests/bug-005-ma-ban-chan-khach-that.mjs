// BUG-005 (mới): mã bàn 4 số theo lượt (V39) — người ngoài có link QR cũ gửi 20 mã sai thì khách THẬT nhập ĐÚNG mã
// cũng bị chặn 429 trong 10 phút. Bài dùng X-Forwarded-For cho nhanh (máy test kết nối thẳng); ngoài thực tế kẻ phá
// chỉ cần ~4 IP thật (bật/tắt 4G) vì mỗi IP được 5 lần.
import { client, login, sql, fakeClockIn, verdict } from './lib.mjs';

fakeClockIn(['cashier']);
const mgr = await login('tuan.nguyen');
const quay = await login('khu.thu.ngan');
const before = (await mgr.req('GET', '/api/settings/ordering')).data;
try {
  await mgr.req('PUT', '/api/settings/ordering', { ...before, requireTableCode: true });
  const table = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.qr_token IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.id DESC LIMIT 1`);
  await quay.req('POST', `/api/thu-ngan/tables/${table}/open`, { guests: 2 });
  const pin = sql(`SELECT table_pin FROM orders WHERE table_id = ${table} AND status = 'open' ORDER BY id DESC LIMIT 1`);
  const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${table}`);
  const call = (code, ip) => client().req('POST', `/api/public/qr/${token}/items/999999999/cancel`, {}, { 'X-Table-Code': code, 'X-Forwarded-For': ip });

  const attacker = [];
  for (let i = 0; i < 20; i++) {
    const wrong = String((Number(pin) + 1 + i) % 10000).padStart(4, '0');
    attacker.push((await call(wrong, `203.0.113.${(i % 4) + 1}`)).status); // 4 IP × 5 lần
  }
  const guest = await call(pin, '198.51.100.77');
  verdict('BUG-005', guest.status === 429, [
    `Người ngoài, 20 mã sai từ 4 IP → ${attacker.join(',')}`,
    `Khách thật ở IP khác, nhập ĐÚNG mã ${pin} → ${guest.status} "${guest.data?.message}"`,
    '(mong đợi: mã đúng được nhận — 404 "Không tìm thấy món" vì bài gọi hủy món không tồn tại)',
  ].join('\n'));
} finally {
  await mgr.req('PUT', '/api/settings/ordering', before);
}
