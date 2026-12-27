// [03-thu-ngan.mjs] A, D1–D16: Nhắn nhà hàng (V37, thay gọi nhân viên) + yêu cầu thanh toán, hủy món / hủy đơn, chuyển bàn, hóa đơn, thanh toán
import { BASE, DB, FIXTURES, OUT, UPLOADS, sql, fakeClockIn, fakeClockOut, openAllDay } from '../lib/env.mjs';
openAllDay('03'); // chạy giờ nào cũng gửi món được (trả lại giờ mở cửa khi xong)
fakeClockIn(); // thu ngân, bếp phải đã vào ca (V22)
// Bộ này thử luồng bếp / thu ngân: tắt bắt buộc phục vụ xác nhận đơn (V22; luồng xác nhận thử ở bộ 13).
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
// Phục vụ phải vào ca mới nhận yêu cầu (V22): giả lập nam.hoang đã chấm công vào ca (không gắn khu → thấy mọi khu).
sql("INSERT INTO attendances (user_id, work_date, check_in, source, note) SELECT id, CURDATE(), NOW() - INTERVAL 1 MINUTE, 'manual', 'Vào ca (kiểm thử)' FROM users WHERE username='nam.hoang'; SELECT 1");
// Gọi thử API đợt 2 (yêu cầu, hóa đơn, thanh toán, dashboard) trên backend 8081.
const T05 = sql("SELECT qr_token FROM dining_tables WHERE code='T04'");
const T06 = sql("SELECT qr_token FROM dining_tables WHERE code='T06'");
const T03 = sql("SELECT qr_token FROM dining_tables WHERE code='T03'");
let pass = 0, fail = 0;
const wait = (ms) => new Promise((res) => setTimeout(res, ms)); // tin nhắn của khách cách nhau ≥ 3 giây
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT') };
}
function crc16(s) {
  let crc = 0xffff;
  for (const b of Buffer.from(s, 'utf8')) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

const tn = await login('khu.thu.ngan');
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'"); // KT-09: màn quầy chung phải chọn người thu tiền
const waiter = await login('nam.hoang');
const bep = await login('khu.bep');
const ql = await login('tuan.nguyen');

/* ---------------- Khách: nhắn nhà hàng khi bàn chưa mở (V37) */
sql("UPDATE table_messages SET closed=1 WHERE table_id IN (SELECT id FROM dining_tables WHERE code IN ('T03','T04','T06')); SELECT 1");
let info = await pub(T05);
ok('T05 chưa có tin nhắn / yêu cầu / hóa đơn, bàn chưa mở → chưa gõ được', info.body.chat?.messages.length === 0 && info.body.chat.canType === false
  && info.body.payment === null && info.body.invoice === null, info.body);
let r = await pub(T05 + '/messages', { text: 'Cho mình gọi món' });
ok('bàn chưa mở: gõ tin tự do → 409', r.status === 409 && /Nhờ mở bàn/.test(r.body.message), r);
r = await pub(T05 + '/messages', { openTable: true });
ok('bàn chưa mở: "Nhờ mở bàn" → dòng của khách + nhà hàng tự trả lời', r.status === 200 && r.body.chat.messages.length === 2
  && r.body.chat.messages[0].sender === 'customer' && r.body.chat.messages[0].body === 'Bàn nhờ mở bàn' && r.body.chat.messages[1].sender === 'auto', r.body?.chat);
r = await pub(T05 + '/messages', { openTable: true });
ok('nhờ mở bàn lần 2 khi chưa ai xem → 409', r.status === 409 && /Đã nhờ mở bàn/.test(r.body.message), r);
r = await pub(T05 + '/payment-request', { method: 'cash' });
ok('yêu cầu thanh toán khi chưa gọi món → 409', r.status === 409 && /chưa có món/.test(r.body.message), r);

/* ---------------- Khách gọi món rồi yêu cầu thanh toán */
const menu = (await pub(T05 + '/menu')).body;
const ds = menu.dishes.filter((d) => !d.soldOut);
await tn.post(`/api/thu-ngan/tables/${sql("SELECT id FROM dining_tables WHERE code='T04'")}/open`, {});
const sent = await pub(T05 + '/orders', { items: [{ dishId: ds[0].id, qty: 2 }, { dishId: ds[1].id, qty: 1 }] });
ok('gửi món tạo đơn', sent.status === 200, sent);
const orderId = sent.body.id;

/* ---------------- Khách nhắn khi bàn đang mở, thu ngân đọc + trả lời (V37) */
r = await pub(T05 + '/messages', { text: '  ' });
ok('tin rỗng → 422', r.status === 422 && r.body.fields?.text, r);
r = await pub(T05 + '/messages', { text: 'x'.repeat(201) });
ok('tin quá 200 ký tự → 422', r.status === 422 && /200/.test(r.body.fields?.text), r);
await wait(3700); // luật 3 giây giữa hai tin; giờ tin lưu DATETIME làm tròn tới giây (lệch tới 0,5 giây) nên chờ dư
r = await pub(T05 + '/messages', { text: 'Thêm   chén đũa' });
ok('bàn mở: gõ tự do được, không tự trả lời lần 2', r.status === 200 && r.body.chat.canType === true
  && r.body.chat.messages.at(-1).body === 'Thêm chén đũa' && r.body.chat.messages.filter((m) => m.sender === 'auto').length === 1 && r.body.chat.left === 28, r.body?.chat);
r = await pub(T05 + '/messages', { text: 'Thêm nước' });
ok('nhắn dồn dưới 3 giây → 429', r.status === 429 && /đợi vài giây/.test(r.body.message), r);
const T04_ID = sql("SELECT id FROM dining_tables WHERE code='T04'");
let fl = await tn.get('/api/thu-ngan/floor');
ok('sơ đồ thu ngân: T04 "Khách nhắn" 2 tin chưa đọc, đếm bàn có tin', fl.body.tables.find((t) => t.code === 'T04').unreadMessages === 2 && fl.body.messageCount >= 1, fl.body.tables.find((t) => t.code === 'T04'));
let threads = await tn.get('/api/thu-ngan/messages');
ok('danh sách tin nhắn: T04 đứng đầu (chưa đọc)', threads.status === 200 && threads.body[0]?.tableCode === 'T04' && threads.body[0].unread === 2 && threads.body[0].lastBody === 'Thêm chén đũa', threads.body);
ok('phục vụ không vào được tin nhắn của thu ngân → 403', (await waiter.get('/api/thu-ngan/messages')).status === 403);
r = await tn.post(`/api/thu-ngan/tables/${T04_ID}/messages/read`);
ok('thu ngân xem → hết chưa đọc', r.status === 200 && r.body.unread === 0, r.body);
info = await pub(T05);
ok('khách thấy "Đã xem"', info.body.chat.messages.filter((m) => m.sender === 'customer').every((m) => m.read), info.body.chat);
r = await tn.post(`/api/thu-ngan/tables/${T04_ID}/messages`, { text: 'Nhân viên đến ngay ạ' });
ok('thu ngân trả lời → có tên người trả lời', r.status === 200 && r.body.messages.at(-1).sender === 'staff' && r.body.messages.at(-1).staffName, r.body);
info = await pub(T05);
ok('khách có 2 tin mới của nhà hàng (tự trả lời + thu ngân)', info.body.chat.unread === 2 && info.body.chat.messages.at(-1).sender === 'staff', info.body.chat);
info = await pub(T05 + '/messages/read', {});
ok('khách mở khung → đã xem, thu ngân thấy "Khách đã xem"', info.body.chat.unread === 0
  && (await tn.get(`/api/thu-ngan/tables/${T04_ID}/messages`)).body.messages.at(-1).read === true, info.body.chat);
ok('không còn đường gọi nhân viên cũ', (await pub(T05 + '/requests', { type: 'support', content: '' })).status >= 400
  && (await waiter.get('/api/phuc-vu/requests')).status >= 400);
r = await pub(T05 + '/payment-request', { method: 'bitcoin' });
ok('hình thức sai → 422', r.status === 422 && r.body.fields?.method, r);
r = await pub(T05 + '/payment-request', { method: 'transfer', vatCompany: 'Cty A', vatTaxCode: '123' });
ok('mã số thuế sai → 422', r.status === 422 && r.body.fields?.vatTaxCode, r);
r = await pub(T05 + '/payment-request', { method: 'transfer', vatCompany: 'Công ty TNHH Thử', vatTaxCode: '0312345678-001' });
ok('yêu cầu thanh toán → Mới', r.status === 200 && r.body.payment?.status === 'new' && r.body.payment.paymentMethod === 'transfer', r);
ok('khung tin nhắn có dòng hệ thống "yêu cầu thanh toán", không tính chưa đọc', r.body.chat.messages.at(-1).sender === 'system'
  && /yêu cầu thanh toán \(Chuyển khoản\)/.test(r.body.chat.messages.at(-1).body) && (await tn.get(`/api/thu-ngan/tables/${T04_ID}/messages`)).body.unread === 0, r.body?.chat);
r = await pub(T05 + '/payment-request', { method: 'cash' });
ok('yêu cầu thanh toán lần 2 → 409', r.status === 409, r);

/* ---------------- Thu ngân: yêu cầu */
let reqs = await tn.get('/api/thu-ngan/requests');
const t05reqs = reqs.body.items.filter((x) => x.tableCode === 'T04');
ok('thu ngân thấy yêu cầu thanh toán của T05 (bảng chỉ còn yêu cầu thanh toán)', t05reqs.length === 1 && t05reqs[0].type === 'payment'
  && reqs.body.items.every((x) => x.type === 'payment'), reqs.body.items.map((x) => x.tableCode + x.type));
ok('không còn API danh sách nhân viên (dùng bộ đàm)', (await tn.get('/api/thu-ngan/staff')).status >= 400);
const payReqId = t05reqs.find((x) => x.type === 'payment').id;
r = await tn.post(`/api/thu-ngan/requests/${payReqId}/done`);
ok('bàn giao 4.1: đã bỏ API Hoàn thành yêu cầu (yêu cầu thanh toán tự hoàn thành khi thu tiền)', r.status === 404 || r.status === 405, r.status);
ok('V38: yêu cầu không còn trạng thái "Đã báo NV", không còn trường người được giao',
  !('forwardedAt' in t05reqs[0]) && !('assignedName' in t05reqs[0])
  && sql("SELECT COUNT(*) FROM permissions WHERE code='service_request.serve'") === '0'
  && sql("SELECT CHECK_CLAUSE LIKE '%forwarded%' FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND CONSTRAINT_NAME='chk_sr_status'") === '0',
  t05reqs[0]);
const floor = await tn.get('/api/thu-ngan/floor');
const ft = floor.body.tables.find((t) => t.code === 'T04');
ok('sơ đồ bàn: T05 cờ thanh toán, đếm yêu cầu thanh toán, tin đã đọc hết', ft.paymentRequest === true && ft.unreadMessages === 0 && floor.body.requestCount >= 1, ft);
// Hóa đơn mẫu "hôm nay" bắt đầu từ 11:00 nên chạy test buổi sáng doanh thu có thể = 0.
ok('doanh thu hôm nay là số không âm', Number.isInteger(floor.body.revenueToday) && floor.body.revenueToday >= 0, floor.body.revenueToday);

/* ---------------- Lập hóa đơn khi còn món chưa xong */
let detail = await tn.get('/api/thu-ngan/orders/' + orderId);
ok('chi tiết đơn có yêu cầu thanh toán', detail.body.requests.some((x) => x.type === 'payment') && detail.body.invoice === null, detail.body.requests);
let pv = await tn.get(`/api/thu-ngan/orders/${orderId}/invoice-preview`);
ok('xem trước: 2 món chặn, VAT điền sẵn', pv.body.blockers.length === 2 && pv.body.vatTaxCode === '0312345678-001' && pv.body.requestedMethod === 'transfer', pv.body);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
ok('lập hóa đơn khi còn món chưa xong → 409', r.status === 409 && /Còn 2 món chưa xong/.test(r.body.message), r);

/* ---------------- Hủy món (thu ngân), bếp làm món còn lại */
const items = sent.body.items;
r = await tn.post(`/api/thu-ngan/items/${items[1].id}/cancel`, { reason: 'other', note: '' });
ok('hủy món: Khác mà thiếu lý do → 422', r.status === 422, r);
r = await tn.post(`/api/thu-ngan/items/${items[1].id}/cancel`, { reason: 'wrong_order', note: '' });
ok('thu ngân hủy món chờ chế biến', r.body.order.items.find((i) => i.id === items[1].id).status === 'cancelled', r);
await bep.post('/api/bep/items/start', { ids: [items[0].id] });
// V41: thu ngân hủy được cả món đang chế biến (không cộng lại kho) — kiểm ở 26-huy-mon-dang-lam.mjs.
r = await tn.post(`/api/thu-ngan/orders/${orderId}/cancel`, { reason: 'left', note: '' });
ok('hủy đơn có món đang làm → 409', r.status === 409 && /đã chế biến/.test(r.body.message), r);
await bep.post('/api/bep/items/complete', { ids: [items[0].id] });

/* ---------------- Lập hóa đơn */
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: 'Cty B', vatTaxCode: '' });
ok('có tên công ty thiếu MST → 422', r.status === 422 && r.body.fields?.vatTaxCode, r);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: 'Công ty TNHH Thử', vatTaxCode: '0312345678-001' });
const inv = r.body;
const expected = ds[0].price * 2;
ok('lập hóa đơn HD…, tổng đúng, chưa thanh toán', r.status === 200 && /^HD\d{4}-\d{3}$/.test(inv.code) && inv.total === expected && inv.status === 'unpaid', r);
ok('hóa đơn có mã QR chuyển khoản hợp lệ', inv.transfer && inv.transfer.payload.startsWith('000201') && inv.transfer.payload.includes('970436')
  && inv.transfer.payload.slice(-4) === crc16(inv.transfer.payload.slice(0, -4)) && inv.transfer.content === inv.code.replace('-', ' '), inv.transfer);
info = await pub(T05);
ok('khách thấy hóa đơn + QR', info.body.invoice?.code === inv.code && info.body.invoice.transfer?.amount === expected && info.body.order.locked, info.body.invoice);
r = await pub(T05 + '/orders', { items: [{ dishId: ds[2].id, qty: 1 }] });
ok('đơn khóa: khách gửi thêm → 409', r.status === 409, r);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
ok('lập hóa đơn lần 2 → 409', r.status === 409, r);

/* ---------------- Thu tiền: lỗi */
r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: expected - 1000 }] });
ok('tổng thu chưa khớp → 422', r.status === 422 && /chưa khớp/.test(r.body.message), r);
r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: expected, cashGiven: expected - 1 }] });
ok('tiền khách đưa chưa đủ → 422', r.status === 422, r);

/* ---------------- Hủy hóa đơn, lập lại */
r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/cancel`, { reason: 'abc' });
ok('lý do hủy < 5 ký tự → 422', r.status === 422, r);
r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/cancel`, { reason: 'Khách gọi thêm món' });
ok('hủy hóa đơn chưa thanh toán', r.body.status === 'cancelled' && r.body.cancelReason === 'Khách gọi thêm món', r);
info = await pub(T05);
ok('khách: đơn mở khóa, không còn hóa đơn', info.body.invoice === null && info.body.order.locked === false, info.body);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
const inv2 = r.body;
ok('lập lại hóa đơn mới', r.status === 200 && inv2.code !== inv.code, r);

/* ---------------- Thu tiền: hai hình thức */
const cashPart = 100000;
r = await tn.post(`/api/thu-ngan/invoices/${inv2.id}/pay`, { cashierId: LINH_ID, payments: [
  { method: 'cash', amount: cashPart, cashGiven: 200000 },
  { method: 'transfer', amount: expected - cashPart, transactionRef: 'FT123' },
] });
ok('thanh toán 2 hình thức → Đã thanh toán, tiền thối đúng', r.status === 200 && r.body.status === 'paid' && r.body.payments[0].change === 100000 && r.body.transfer === null, r);
detail = await tn.get('/api/thu-ngan/orders/' + orderId);
ok('đơn Hoàn tất, món đã xong → đã mang ra', detail.body.order.status === 'completed' && detail.body.closedAt && detail.body.order.items.every((i) => ['served', 'cancelled'].includes(i.status)), detail.body.order);
ok('bàn T04 về Trống', sql("SELECT status FROM dining_tables WHERE code='T04'") === 'available');
ok('yêu cầu thanh toán tự Hoàn thành', sql(`SELECT status FROM service_requests WHERE id=${payReqId}`) === 'done');
ok('thanh toán xong: đóng khung tin nhắn, lượt sau trống', sql(`SELECT COUNT(*) FROM table_messages WHERE table_id=${T04_ID} AND closed=0`) === '0'
  && sql(`SELECT COUNT(*) FROM table_messages WHERE table_id=${T04_ID} AND closed=1`) !== '0');
info = await pub(T05);
ok('khách thấy "Cảm ơn quý khách"', info.body.order === null && info.body.paid?.code === inv2.code, info.body);
r = await tn.post(`/api/thu-ngan/invoices/${inv2.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: expected }] });
ok('thanh toán lại → 409 đã xử lý', r.status === 409 && /đã được xử lý/.test(r.body.message), r);
r = await tn.post(`/api/thu-ngan/invoices/${inv2.id}/cancel`, { reason: 'Thử hủy hóa đơn đã trả' });
ok('hủy hóa đơn đã thanh toán → 409', r.status === 409, r);

/* ---------------- Danh sách hóa đơn / đơn */
let list = await tn.get('/api/thu-ngan/invoices');
ok('danh sách hóa đơn hôm nay có 2 hóa đơn vừa lập', list.body.items.some((x) => x.code === inv.code && x.status === 'cancelled') && list.body.items.some((x) => x.code === inv2.code && x.status === 'paid'), list.body.count);
ok('tổng theo hình thức có chuyển khoản', list.body.byMethod.transfer >= expected - cashPart, list.body.byMethod);
r = await tn.get(`/api/thu-ngan/invoices?keyword=${encodeURIComponent(inv2.code)}`);
ok('tìm hóa đơn theo mã', r.body.items.length === 1 && r.body.items[0].methods.join() === 'cash,transfer', r.body);
r = await tn.get('/api/thu-ngan/invoices?from=2026-01-01&to=2026-11-14');
ok('khoảng ngày > 31 → 422', r.status === 422, r);
r = await tn.get('/api/thu-ngan/orders?status=completed');
ok('đơn hoàn tất hôm nay có đơn T05', r.body.items.some((o) => o.id === orderId && o.invoiceCode === inv2.code), r.body.count);
r = await tn.get('/api/thu-ngan/orders?status=awaiting_payment');
ok('lọc chờ thanh toán (rỗng)', r.status === 200 && r.body.items.every((o) => o.status === 'awaiting_payment'), r.body);
r = await tn.get('/api/thu-ngan/invoices/' + inv2.id);
ok('chi tiết hóa đơn có thông tin nhà hàng', r.body.restaurant.name && r.body.lines.length === 1, r.body.restaurant);

/* ---------------- Chuyển bàn */
const t03order = sql("SELECT o.id FROM orders o JOIN dining_tables t ON t.id=o.table_id WHERE t.code='T03' AND o.status='open'");
r = await pub(T03 + '/messages', { text: 'Cho thêm đá' });
ok('khách T03 nhắn trước khi chuyển bàn', r.status === 200, r);
const targets = await tn.get('/api/thu-ngan/move-targets');
const t05target = targets.body.find((t) => t.code === 'T04');
ok('bàn đích có T04, không có T03/VIP01', t05target && !targets.body.some((t) => ['T03', 'VIP01', 'SV01'].includes(t.code)), targets.body.map((t) => t.code));
const vip = sql("SELECT id FROM dining_tables WHERE code='VIP01'");
r = await tn.post(`/api/thu-ngan/orders/${t03order}/move`, { tableId: vip });
ok('chuyển sang bàn có khách → 409', r.status === 409 && /vừa có khách/.test(r.body.message), r);
r = await tn.post(`/api/thu-ngan/orders/${t03order}/move`, { tableId: t05target.id });
ok('chuyển T03 → T04', r.status === 200 && r.body.order.tableCode === 'T04', r);
ok('T03 Trống, T04 Có khách', sql("SELECT status FROM dining_tables WHERE code='T03'") === 'available' && sql("SELECT status FROM dining_tables WHERE code='T04'") === 'occupied');
ok('khung tin nhắn của T03 đi theo sang T04', sql("SELECT COUNT(*) FROM table_messages m JOIN dining_tables t ON t.id=m.table_id WHERE t.code='T03' AND m.closed=0") === '0'
  && sql(`SELECT body FROM table_messages WHERE table_id=${T04_ID} AND closed=0 AND sender='customer' ORDER BY id DESC LIMIT 1`) === 'Cho thêm đá');
info = await pub(T03);
ok('QR T03 không còn thấy đơn', info.body.order === null, info.body.order);

/* ---------------- Hủy đơn */
await tn.post(`/api/thu-ngan/tables/${sql("SELECT id FROM dining_tables WHERE code='T06'")}/open`, {});
const s6 = await pub(T06 + '/orders', { items: [{ dishId: ds[3].id, qty: 1 }] });
await pub(T06 + '/messages', { text: 'Bàn mình đổi ý không ăn nữa' });
r = await tn.post(`/api/thu-ngan/orders/${s6.body.id}/cancel`, { reason: 'left', note: '' });
ok('hủy đơn → Đã hủy, bàn Trống, khung tin nhắn đóng theo', r.body.order.status === 'cancelled' && sql("SELECT status FROM dining_tables WHERE code='T06'") === 'available'
  && sql(`SELECT COUNT(*) FROM table_messages WHERE table_id=(SELECT id FROM dining_tables WHERE code='T06') AND closed=0`) === '0', r.body.order?.status);

/* ---------------- Quản lý: tài khoản nhận tiền, dashboard */
r = await tn.get('/api/settings/payment');
ok('thu ngân không xem cấu hình thanh toán → 403', r.status === 403, r.status);
r = await ql.get('/api/settings/payment');
ok('quản lý xem tài khoản nhận tiền', r.body.configured && r.body.bankBin === '970436', r.body);
r = await ql.put('/api/settings/payment', { bankBin: '12', bankName: '', accountNo: '1', accountName: '' });
ok('cấu hình sai → 422 (3 lỗi)', r.status === 422 && Object.keys(r.body.fields).length === 3, r.body);
r = await ql.put('/api/settings/payment', { bankBin: '970422', bankName: 'MB Bank', accountNo: '0123456789', accountName: 'Nhà hàng Green Lotus' });
ok('lưu tài khoản: tên chủ TK in hoa không dấu', r.body.accountName === 'NHA HANG GREEN LOTUS' && r.body.bankBin === '970422', r.body);
for (const p of ['today', 'yesterday', 'last7', 'last30', 'thisMonth', 'lastMonth']) {
  const rev = await ql.get('/api/dashboard/revenue?period=' + p);
  const sum = rev.body.series.reduce((a, x) => a + x.current, 0);
  ok(`doanh thu ${p}: có dữ liệu, tổng biểu đồ = tổng`, rev.body.hasData && sum === rev.body.total && rev.body.orders > 0, { total: rev.body.total, sum, n: rev.body.series.length });
}
const top = await ql.get('/api/dashboard/top-dishes?period=last30');
ok('món bán chạy / chậm', top.body.best.length === 5 && top.body.slow.length === 5 && top.body.best[0].share === 100, top.body.best.map((d) => d.name + ':' + d.quantity));
// Dashboard bản mới (26/11/2026): mọi số liệu trong một lần gọi, phải khớp với các API cũ.
for (const p of ['today', 'last7', 'last30', 'thisMonth']) {
  const ov = (await ql.get('/api/dashboard/overview?period=' + p)).body;
  const rev = (await ql.get('/api/dashboard/revenue?period=' + p)).body;
  const sumCat = ov.byCategory.reduce((a, x) => a + x.value, 0);
  const hourOrders = ov.peakHours.reduce((a, x) => a + x.orders, 0);
  ok(`tổng quan ${p}: doanh thu / số đơn khớp API doanh thu`, ov.revenue.value === rev.total && ov.orders.value === rev.orders && ov.avgOrder.value === rev.avgOrder, { ov: ov.revenue, rev: rev.total });
  ok(`tổng quan ${p}: cơ cấu theo danh mục cộng lại ≈ doanh thu, giờ đông khách đủ số đơn`,
    Math.abs(sumCat - ov.revenue.value) <= ov.byCategory.length && hourOrders === ov.orders.value, { sumCat, total: ov.revenue.value, hourOrders });
}
const ov30 = (await ql.get('/api/dashboard/overview?period=last30')).body;
const qty30 = Object.fromEntries(top.body.best.map((d) => [d.id, d.quantity]));
ok('tổng quan: số phần từng món khớp API món bán chạy, có phân loại món ăn / đồ uống',
  ov30.dishes.filter((d) => qty30[d.id] !== undefined).every((d) => d.quantity === qty30[d.id])
  && ov30.dishes.some((d) => d.kind === 'drink') && ov30.dishes.some((d) => d.kind === 'food'), ov30.dishes.slice(0, 3));
ok('tổng quan: số khách và trả tiền theo cách có số liệu', ov30.guests.value >= 0 && ov30.byPayment.length > 0, { g: ov30.guests, pay: ov30.byPayment });
r = await tn.get('/api/dashboard/overview');
ok('thu ngân không xem tổng quan Dashboard → 403', r.status === 403, r.status);
fakeClockOut(); // không ảnh hưởng bộ chấm công – lương

console.log(`\n${pass} PASS, ${fail} FAIL`);
