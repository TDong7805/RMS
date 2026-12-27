// [23-nhan-nha-hang.mjs] "Nhắn nhà hàng" (V37, 11/12/2026) — phần chưa thử ở 03 / 05 / 13:
//  giới hạn 30 tin mỗi lượt khách, thu ngân không nhắn được bàn chưa có khách, tin của thu ngân tối đa 200 ký tự,
//  bàn đã mở thì không còn nút "Nhờ mở bàn", tự trả lời chỉ một lần mỗi lượt, lượt mới sau khi đóng bàn bắt đầu trống.
// Luồng chính (đọc / trả lời / "Đã xem" / thanh toán đóng khung / chuyển bàn / hủy đơn) nằm ở 03-thu-ngan.mjs.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('23');
fakeClockIn(['cashier']);

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST') };
}
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
const tn = await login('khu.thu.ngan');

const table = sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = sql(`SELECT qr_token FROM dining_tables WHERE id=${table}`);
sql(`UPDATE table_messages SET closed=1 WHERE table_id=${table}; SELECT 1`);

/* ---------------- Thu ngân không nhắn bàn trống chưa có tin */
let r = await tn.post(`/api/thu-ngan/tables/${table}/messages`, { text: 'Chào bạn' });
ok('bàn trống chưa có tin: thu ngân nhắn → 409', r.status === 409 && /chưa có khách nhắn/.test(r.body?.message), r);
r = await tn.get(`/api/thu-ngan/tables/${table}/messages`);
ok('khung trống của bàn: 0 tin', r.status === 200 && r.body.messages.length === 0 && r.body.unread === 0, r.body);

/* ---------------- Bàn đã mở: không còn "Nhờ mở bàn" */
r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
const orderId = r.body?.order?.id;
ok('thu ngân mở bàn', r.status === 200 && orderId, r);
r = await pub(token + '/messages', { openTable: true });
ok('bàn đã mở: "Nhờ mở bàn" → 409', r.status === 409 && /đã được mở/.test(r.body?.message), r);
r = await pub(token + '/messages', { text: 'Cho mình xin menu đồ uống' });
ok('tin đầu tiên của lượt → có tự trả lời', r.status === 200 && r.body.chat.messages.map((m) => m.sender).join(',') === 'customer,auto', r.body?.chat);
r = await tn.post(`/api/thu-ngan/tables/${table}/messages`, { text: 'y'.repeat(201) });
ok('thu ngân trả lời quá 200 ký tự → 422', r.status === 422 && r.body.fields?.text, r);
r = await tn.post(`/api/thu-ngan/tables/${table}/messages`, { text: 'Dạ, nhân viên mang tới ngay ạ' });
ok('thu ngân trả lời → tin của khách thành đã xem', r.status === 200 && r.body.unread === 0 && r.body.messages[0].read === true, r.body);

/* ---------------- Tối đa 30 tin mỗi lượt khách */
const many = Array.from({ length: 28 }, (_, i) => `(${table}, ${orderId}, 'customer', 'Tin thử ${i}', NOW() - INTERVAL 1 MINUTE)`).join(',');
sql(`INSERT INTO table_messages (table_id, order_id, sender, body, created_at) VALUES ${many}; SELECT 1`);
let info = (await pub(token)).body;
ok('khách còn 1 tin (đã gửi 29)', info.chat.left === 1, info.chat.left);
sql(`UPDATE table_messages SET created_at = NOW() - INTERVAL 1 MINUTE WHERE table_id=${table} AND closed=0; SELECT 1`); // khỏi chờ 3 giây
r = await pub(token + '/messages', { text: 'Tin thứ 30' });
ok('tin thứ 30 vẫn gửi được, không tự trả lời lần 2', r.status === 200 && r.body.chat.left === 0 && r.body.chat.messages.filter((m) => m.sender === 'auto').length === 1, r.body?.chat?.left);
sql(`UPDATE table_messages SET created_at = NOW() - INTERVAL 1 MINUTE WHERE table_id=${table} AND closed=0; SELECT 1`);
r = await pub(token + '/messages', { text: 'Tin thứ 31' });
ok('tin thứ 31 → 409, nhắc gọi nhân viên', r.status === 409 && /tối đa 30 tin/.test(r.body?.message), r);

/* ---------------- Đóng bàn → lượt sau trống */
sql(`UPDATE order_items SET status='cancelled' WHERE order_id=${orderId}; SELECT 1`);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/close`);
ok('đóng bàn chưa gọi món', r.status === 200, r);
info = (await pub(token)).body;
ok('lượt mới: khung tin nhắn trống, chưa gõ được, đủ 30 tin', info.chat.messages.length === 0 && info.chat.canType === false && info.chat.left === 30, info.chat);
ok('danh sách tin nhắn của thu ngân không còn bàn này', !(await tn.get('/api/thu-ngan/messages')).body.some((x) => x.tableId === String(table)));

/* ---------------- "Nhờ mở bàn" → chuông thu ngân, bấm vào mở đúng bàn trên sơ đồ (27/12/2026) */
r = await pub(token + '/messages', { openTable: true });
ok('bàn trống: khách bấm "Nhờ mở bàn"', r.status === 200, r);
const code = sql(`SELECT code FROM dining_tables WHERE id=${table}`);
const noti = (await tn.get('/api/notifications')).body.items.find((n) => n.title === `Bàn ${code} nhờ mở bàn`);
ok('chuông thu ngân có thông báo, bấm vào → /thu-ngan?ban=<id>', noti && noti.href === `/thu-ngan?ban=${table}`, noti);
sql(`UPDATE table_messages SET closed=1 WHERE table_id=${table}; SELECT 1`);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
