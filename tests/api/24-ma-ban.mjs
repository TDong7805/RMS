// [24-ma-ban.mjs] Mã bàn 4 số theo lượt khách (V39, KT-14, 14/12/2026).
//  Mã QR dán cố định trên bàn; bật "Khách nhập mã bàn" thì gửi món / hủy món / nhắn / yêu cầu & hủy thanh toán phải kèm
//  header X-Table-Code đúng mã của đơn đang mở. Mã chỉ nhân viên thấy; lượt khách mới có mã mới; đoán sai nhiều lần → 429.
// Bộ tự bật cấu hình rồi trả về như cũ (tắt) khi xong.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('24');
fakeClockIn(['cashier']);

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT') };
}
/** Gọi API của trang khách; code = mã bàn gửi kèm (bỏ trống = không gửi header); ip = giả IP khách qua X-Forwarded-For
 *  (bộ test gọi từ chính máy chủ — proxy cùng máy được tin, xem server.tomcat.remoteip.internal-proxies). */
const pub = (p, body, code, ip) => fetch(BASE + '/api/public/qr/' + p, {
  method: body === undefined ? 'GET' : 'POST',
  headers: { 'Content-Type': 'application/json', ...(code ? { 'X-Table-Code': code } : {}), ...(ip ? { 'X-Forwarded-For': ip } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
}).then(j);
const ql = await login('tuan.nguyen');
const tn = await login('khu.thu.ngan');

const before = (await ql.get('/api/settings/ordering')).body;
ok('cấu hình mặc định: chưa bắt khách nhập mã bàn', before && before.requireTableCode === false, before);
const setRequire = (v) => ql.put('/api/settings/ordering', { ...before, requireTableCode: v });

const pickTable = (skip = 0) => sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1 OFFSET ${skip}`);
const table = pickTable();
const token = sql(`SELECT qr_token FROM dining_tables WHERE id=${table}`);
const dish = (await pub(token + '/menu')).body.dishes.find((d) => !d.soldOut);

/* ---------------- Chưa bật: như cũ */
let r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
const orderId = r.body?.order?.id;
const pin = sql(`SELECT table_pin FROM orders WHERE id=${orderId}`);
ok('mở bàn sinh mã 4 số cho lượt khách', r.status === 200 && /^\d{4}$/.test(pin), pin);
ok('chưa bật: chi tiết đơn không hiện mã', r.body.tablePin === null, r.body.tablePin);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
ok('chưa bật: khách gửi món không cần mã', r.status === 200, r);

/* ---------------- Bật cấu hình */
r = await tn.put('/api/settings/ordering', { ...before, requireTableCode: true });
ok('thu ngân không bật được "Khách nhập mã bàn"', r.status === 403, r.status);
r = await setRequire(true);
ok('quản lý bật "Khách nhập mã bàn"', r.status === 200 && r.body.requireTableCode === true, r);
r = await tn.get(`/api/thu-ngan/orders/${orderId}`);
ok('thu ngân thấy mã bàn trong chi tiết đơn', r.status === 200 && r.body.tablePin === pin, r.body?.tablePin);
let info = (await pub(token)).body;
ok('trang khách: báo cần mã, KHÔNG lộ mã', info.tableCodeRequired === true && !JSON.stringify(info).includes(`"${pin}"`), info.tableCodeRequired);
ok('trang khách: xem thực đơn không cần mã', (await pub(token + '/menu')).status === 200);

/* ---------------- Gửi món */
const wrong = pin === '0000' ? '1111' : '0000';
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
ok('gửi món không kèm mã → 403', r.status === 403 && /mã bàn/i.test(r.body?.message), r);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] }, wrong);
ok('gửi món sai mã → 403 "chưa đúng", báo còn 4 lần thử', r.status === 403 && /chưa đúng \(còn 4 lần thử\)/.test(r.body?.message), r);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 2, note: 'mã đúng' }] }, pin);
ok('gửi món đúng mã → 200', r.status === 200 && r.body.items.some((i) => i.note === 'mã đúng'), r);
const item = r.body.items.find((i) => i.note === 'mã đúng');

/* ---------------- Hủy món, nhắn, thanh toán */
r = await pub(`${token}/items/${item.id}/cancel`, {});
ok('hủy món không kèm mã → 403', r.status === 403, r);
r = await pub(`${token}/items/${item.id}/cancel`, {}, pin);
ok('hủy món đúng mã → 200', r.status === 200 && r.body.items.find((i) => i.id === item.id).status === 'cancelled', r);
r = await pub(token + '/messages', { text: 'Cho thêm đá' });
ok('nhắn nhà hàng không kèm mã → 403', r.status === 403, r);
r = await pub(token + '/messages', { text: 'Cho thêm đá' }, pin);
ok('nhắn nhà hàng đúng mã → 200', r.status === 200 && r.body.chat.messages.some((m) => m.body === 'Cho thêm đá'), r.body?.chat);
r = await pub(token + '/payment-request', { method: 'cash', vatCompany: '', vatTaxCode: '' });
ok('yêu cầu thanh toán không kèm mã → 403', r.status === 403, r);
r = await pub(token + '/payment-request', { method: 'cash', vatCompany: '', vatTaxCode: '' }, pin);
ok('yêu cầu thanh toán đúng mã → 200', r.status === 200 && r.body.payment, r);
r = await pub(`${token}/requests/${r.body.payment.id}/cancel`, {}, pin);
ok('hủy yêu cầu thanh toán đúng mã → 200', r.status === 200 && !r.body.payment, r);

/* ---------------- Lượt khách mới: mã cũ hết hiệu lực */
r = await tn.post(`/api/thu-ngan/orders/${orderId}/cancel`, { reason: 'left', note: 'Kiểm thử mã bàn' });
ok('thu ngân hủy đơn (khách về)', r.status === 200, r);
info = (await pub(token)).body;
ok('bàn chưa mở: không cần mã, vẫn "Nhờ mở bàn" được', info.tableCodeRequired === false
  && (await pub(token + '/messages', { openTable: true })).status === 200, info.tableCodeRequired);
r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
const order2 = r.body?.order?.id;
const pin2 = r.body?.tablePin;
ok('lượt mới có mã mới, hiện ngay khi mở bàn', r.status === 200 && /^\d{4}$/.test(pin2 ?? '') && pin2 === sql(`SELECT table_pin FROM orders WHERE id=${order2}`), r.body?.tablePin);
if (pin2 !== pin) {
  r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] }, pin);
  ok('mã của lượt trước không dùng được nữa → 403', r.status === 403, r);
}

/* ---------------- Đoán mã: tối đa 5 lần sai mỗi IP cho một bàn */
// Đã sai 1 lần (nếu mã cũ khác mã mới) ở trên; sai tiếp cho đủ 5.
let wrongs = pin2 !== pin ? 1 : 0;
const bad = pin2 === '0000' ? '1111' : '0000';
while (wrongs < 5) {
  r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] }, bad);
  wrongs++;
}
ok('lần sai thứ 5 vẫn là 403, báo đã sai nhiều lần', r.status === 403 && /sai nhiều lần, vui lòng thử lại sau 10 phút/.test(r.body?.message), r);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] }, pin2);
ok('sai quá 5 lần: cả mã đúng cũng tạm bị chặn → 429', r.status === 429 && /nhiều lần/.test(r.body?.message), r);
ok('nhân viên gọi món hộ / thu ngân không bị ảnh hưởng', (await tn.get(`/api/thu-ngan/orders/${order2}`)).status === 200);

/* ---------------- BUG-005: người ngoài đoán sai đủ trần cả bàn (20) không được khóa khách thật */
for (const ip of ['10.24.0.1', '10.24.0.2', '10.24.0.3']) {
  for (let k = 0; k < 5; k++) await pub(token + '/messages', { text: 'KT đoán mã' }, bad, ip);
}
// Thao tác ghi nhẹ: hủy một yêu cầu không có — mã đúng thì qua cổng mã bàn rồi mới báo 404 (không đụng chống spam tin nhắn).
r = await pub(token + '/requests/999999999/cancel', {}, pin2, '10.24.0.9');
ok('BUG-005: cả bàn đã bị đoán sai 20 lần, khách thật ở máy khác nhập ĐÚNG mã → vẫn được nhận (qua cổng mã bàn)', r.status !== 429 && r.status !== 403, r);
r = await pub(token + '/messages', { text: 'KT đoán mã' }, bad, '10.24.0.10');
const r2 = await pub(token + '/requests/999999999/cancel', {}, pin2, '10.24.0.10');
ok('BUG-005: quá trần cả bàn thì mỗi IP chỉ được sai 1 lần (lần sau, kể cả mã đúng → 429)', r.status === 403 && r2.status === 429, [r.status, r2.status]);

/* ---------------- Dọn */
await tn.post(`/api/thu-ngan/orders/${order2}/close`);
r = await setRequire(false);
ok('quản lý tắt lại "Khách nhập mã bàn"', r.status === 200 && r.body.requireTableCode === false, r);
r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
ok('tắt rồi: chi tiết đơn không hiện mã', r.status === 200 && r.body.tablePin === null, r.body?.tablePin);
await tn.post(`/api/thu-ngan/orders/${r.body.order.id}/close`);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
