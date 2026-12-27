// [05-mo-ban.mjs] A2b, B22–B25: mở bàn, đóng bàn, tự đóng, khách đặt trước đến
import { BASE, DB, FIXTURES, OUT, UPLOADS, sql, fakeClockIn, fakeClockOut, openAllDay, topUpKitchen } from '../lib/env.mjs';
openAllDay('05'); // chạy giờ nào cũng gửi món được (trả lại giờ mở cửa khi xong)
fakeClockIn(); // thu ngân, bếp phải đã vào ca (V22)
// Bộ này thử luồng bếp / thu ngân: tắt bắt buộc phục vụ xác nhận đơn (V22; luồng xác nhận thử ở bộ 13).
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
// Kiểm thử "Mở bàn": QR chỉ gửi được món khi thu ngân đã mở bàn; đóng bàn; tự đóng; khách đặt trước đến.
let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 300)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(j);
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT') };
}
const tn = await login('khu.thu.ngan');
const ql = await login('tuan.nguyen');
const table = (code) => ({ id: sql(`SELECT id FROM dining_tables WHERE code='${code}'`), token: sql(`SELECT qr_token FROM dining_tables WHERE code='${code}'`) });

// Chọn một bàn trống, không có đặt trước
const floor = (await tn.get('/api/thu-ngan/floor')).body;
const free = floor.tables.find((t) => t.status === 'available' && !t.order && !t.reservation);
const T = table(free.code);
const menu = (await pub(T.token + '/menu')).body;
const dish = menu.dishes.find((d) => !d.soldOut);
// Các bộ trước gọi món làm Bếp & quầy cạn dần: bảo đảm món này còn đủ cho các lần gọi bên dưới (KitchenStock, V35).
topUpKitchen([dish.id], 10);

let info = (await pub(T.token)).body;
ok(`bàn ${free.code} chưa mở: QR xem được thực đơn, chưa có đơn`, info.order === null && menu.dishes.length > 10, info.order);
let r = await pub(T.token + '/orders', { items: [{ dishId: dish.id, qty: 1, note: '' }] });
ok('bàn chưa mở → gửi món bị chặn', r.status === 409 && /chưa được mở/.test(r.body?.message), r);
sql(`UPDATE table_messages SET closed=1 WHERE table_id=${T.id}; SELECT 1`);
r = await pub(T.token + '/messages', { openTable: true });
ok('bàn chưa mở vẫn nhắn được "Nhờ mở bàn" (V37)', r.status === 200 && r.body.chat?.messages[0]?.body === 'Bàn nhờ mở bàn' && r.body.chat.canType === false, r);
ok('sơ đồ thu ngân: bàn chưa mở mà có tin → "Khách nhắn"', (await tn.get('/api/thu-ngan/floor')).body.tables.find((t) => t.id === T.id)?.unreadMessages === 1);

r = await tn.post(`/api/thu-ngan/tables/${T.id}/open`, { guests: 120 });
ok('số khách > 99 → 422', r.status === 422, r);
r = await tn.post(`/api/thu-ngan/tables/${T.id}/open`, { guests: 3 });
ok('thu ngân mở bàn (3 khách) → đơn rỗng', r.status === 200 && r.body.order.items.length === 0 && r.body.guests === 3, r);
const orderId = r.body.order?.id;
ok('mở lần 2 → 409 "đã được mở"', (await tn.post(`/api/thu-ngan/tables/${T.id}/open`, {})).body?.message?.includes('đã được mở'));
ok('sơ đồ: bàn Có khách', sql(`SELECT status FROM dining_tables WHERE id=${T.id}`) === 'occupied');
r = await tn.post(`/api/thu-ngan/orders/${orderId}/close`);
ok('đóng bàn chưa gọi món', r.status === 200 && r.body.order.status === 'cancelled', r);
ok('bàn về Trống, khung tin nhắn của bàn đóng theo', sql(`SELECT status FROM dining_tables WHERE id=${T.id}`) === 'available' && sql(`SELECT COUNT(*) FROM table_messages WHERE table_id=${T.id} AND closed=0`) === '0');

// Mở lại → khách gửi món được → đóng bàn bị chặn
r = await tn.post(`/api/thu-ngan/tables/${T.id}/open`, {});
const order2 = r.body.order.id;
r = await pub(T.token + '/orders', { items: [{ dishId: dish.id, qty: 2, note: '' }] });
ok('bàn đã mở → khách gửi món vào đúng đơn', r.status === 200 && r.body.id === order2 && r.body.items.length === 1, r);
r = await tn.post(`/api/thu-ngan/orders/${order2}/close`);
ok('bàn đã có món → "Đóng bàn" bị chặn (dùng Hủy đơn)', r.status === 409 && /Hủy đơn/.test(r.body?.message), r);
r = await tn.post(`/api/thu-ngan/orders/${order2}/cancel`, { reason: 'left', note: '' });
ok('hủy đơn còn món chờ → bàn đóng', r.status === 200 && sql(`SELECT status FROM dining_tables WHERE id=${T.id}`) === 'available', r);
ok('QR sau khi đóng: không còn đơn', (await pub(T.token)).body.order === null);

// Tự đóng: đặt 1 phút, lùi giờ mở 2 phút, chờ tác vụ chạy (giây 30 mỗi phút)
r = await ql.put('/api/settings/ordering', { openTableTimeoutMinutes: 500 });
ok('cấu hình: > 240 phút → 422', r.status === 422, r);
r = await ql.put('/api/settings/ordering', { openTableTimeoutMinutes: 1 });
ok('cấu hình: tự đóng sau 1 phút', r.status === 200 && r.body.openTableTimeoutMinutes === 1, r);
ok('thu ngân không sửa được cấu hình', (await tn.put('/api/settings/ordering', { openTableTimeoutMinutes: 5 })).status === 403);
r = await tn.post(`/api/thu-ngan/tables/${T.id}/open`, {});
const order3 = r.body.order.id;
sql(`UPDATE orders SET created_at = NOW() - INTERVAL 3 MINUTE WHERE id=${order3}; SELECT 1`);
let closed = false;
for (let i = 0; i < 16 && !closed; i++) {
  await new Promise((res) => setTimeout(res, 5000));
  closed = sql(`SELECT status FROM orders WHERE id=${order3}`) === 'cancelled';
}
ok('bàn mở quá giờ chưa gọi món → tự đóng', closed && /Tự đóng/.test(sql(`SELECT note FROM orders WHERE id=${order3}`)));
await ql.put('/api/settings/ordering', { openTableTimeoutMinutes: 30 });

// Khách đặt trước đến. Không có lịch trong 2 giờ tới (chạy khuya, ngoài giờ) thì test tự thêm
// một lịch "đã xác nhận" vào bàn trống, giờ = bây giờ + 30 phút, và xóa ở cuối bước.
const findRes = async () => (await tn.get('/api/thu-ngan/floor')).body.tables.find((t) => !t.order && t.reservation && t.status !== 'inactive');
let resTable = await findRes();
let ownRes = null;
if (!resTable) {
  const freeT = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.seats >= 2 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.table_id = t.id AND r.status IN ('pending','confirmed') AND DATE(r.reserved_at) = CURDATE()) LIMIT 1`);
  sql(`DELETE FROM reservations WHERE code = 'DB-KT05'; SELECT 1`); // sót từ lần chạy bị ngắt
  sql(`INSERT INTO reservations (code, customer_name, phone, guests, reserved_at, duration_minutes, area_id, table_id, status, source)
       SELECT 'DB-KT05', 'Khách thử tự tạo', '0905050505', 2, NOW() + INTERVAL 30 MINUTE, 90, area_id, id, 'confirmed', 'phone' FROM dining_tables WHERE id = ${freeT}; SELECT 1`);
  ownRes = sql(`SELECT id FROM reservations WHERE code = 'DB-KT05'`);
  resTable = await findRes();
}
if (resTable) {
  r = await tn.post(`/api/thu-ngan/tables/${resTable.id}/open`, { guests: null, reservationId: resTable.reservation.id });
  ok(`khách đặt trước đến (${resTable.code}): mở bàn, số khách lấy từ phiếu đặt`, r.status === 200 && r.body.guests === resTable.reservation.guests, r);
  ok('phiếu đặt chuyển Đã đến', sql(`SELECT status FROM reservations WHERE id=${resTable.reservation.id}`) === 'seated');
  await tn.post(`/api/thu-ngan/orders/${r.body.order.id}/close`);
} else ok('có bàn đặt trước trong 2 giờ tới để thử', false, 'không có');
if (ownRes) sql(`DELETE FROM reservations WHERE id = ${ownRes}; SELECT 1`);

fakeClockOut();
console.log(`\n${pass} PASS, ${fail} FAIL`);
