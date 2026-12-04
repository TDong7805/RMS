// [18-thu-ngan-nghiep-vu.mjs] Đợt Thu ngân (kế hoạch 04/12/2026): tiền đưa thiếu, người đứng máy + PIN, hủy món đã nấu,
// giảm giá, hoàn tiền, khách bỏ về, tách hóa đơn, kết ca kiểm két, khách gọi nhân viên về quầy.
// Mỗi phần tự mở bàn trống, gọi món qua QR, cho bếp làm xong rồi lập hóa đơn — chạy lại được.
import { BASE, sql, fakeClockIn, fakeClockOut, openAllDayToday, ensurePin, standAtCounter } from '../lib/env.mjs';
fakeClockIn();
const restoreHours = openAllDayToday();
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH'), del: call('DELETE') };
}
const tn = await login('khu.thu.ngan');
const bep = await login('khu.bep');
const ql = await login('tuan.nguyen');
const linh = await login('linh.tran');
const uid = (u) => sql(`SELECT id FROM users WHERE username = '${u}'`);
sql("UPDATE users SET pin_failed = 0, pin_locked_until = NULL WHERE username IN ('linh.tran','khoa.le','tuan.nguyen'); SELECT 1");
await tn.del('/api/thu-ngan/operator');

/** Mở một bàn trống, gọi món qua QR (số lượng theo qtys), CHƯA cho bếp làm. Trả { tableId, token, orderId, items, dishes }. */
async function openOrder(qtys = [1]) {
  const t = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.qr_token IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.id LIMIT 1`);
  const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${t}`);
  await tn.post(`/api/thu-ngan/tables/${t}/open`, {});
  const dishes = (await pub(token + '/menu')).body.dishes.filter((d) => !d.soldOut);
  const sent = await pub(token + '/orders', { items: qtys.map((qty, i) => ({ dishId: dishes[i].id, qty })) });
  if (!sent.body?.items) throw new Error('gọi món lỗi: ' + JSON.stringify(sent));
  return { tableId: Number(t), token, orderId: sent.body.id, items: sent.body.items, dishes };
}

/** Như openOrder nhưng bếp đã làm xong mọi món. */
async function servedOrder(qtys = [1]) {
  const o = await openOrder(qtys);
  const ids = o.items.map((i) => i.id);
  await bep.post('/api/bep/items/start', { ids });
  await bep.post('/api/bep/items/complete', { ids });
  return o;
}
const invoiceOf = async (orderId) => (await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
const revenueToday = async () => (await tn.get('/api/thu-ngan/floor')).body.revenueToday;

/* ------------------------------------------------------------------ Việc 4: người đứng máy + mã PIN */
{
  let r = await linh.put('/api/auth/pin', { currentPassword: 'Rms@2026', pin: '12a4' });
  ok('PIN phải đúng 4 chữ số: 12a4 → 422', r.status === 422 && r.body.fields?.pin, r);
  r = await linh.put('/api/auth/pin', { currentPassword: 'sai-mat-khau', pin: '1234' });
  ok('đặt PIN sai mật khẩu hiện tại → 422', r.status === 422 && r.body.fields?.currentPassword, r);
  r = await linh.put('/api/auth/pin', { currentPassword: 'Rms@2026', pin: '1234' });
  ok('thu ngân tự đặt PIN 1234', r.status === 200 && (await linh.get('/api/auth/pin')).body.hasPin === true, r);
  ok('màn dùng chung không đặt PIN riêng → 409', (await tn.put('/api/auth/pin', { currentPassword: 'Rms@2026', pin: '1234' })).status === 409);

  const o = await servedOrder([1]);
  const inv = (await tn.post(`/api/thu-ngan/orders/${o.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total }] });
  ok('màn dùng chung chưa chọn người đứng máy mà thu tiền → 409', r.status === 409 && /người đứng máy/.test(r.body.message), r);
  ok('hủy hóa đơn khi chưa chọn người → 409', (await tn.post(`/api/thu-ngan/invoices/${inv.id}/cancel`, { reason: 'Thử hủy khi chưa chọn' })).status === 409);

  r = await tn.get('/api/thu-ngan/operators');
  ok('danh sách người đứng máy: thu ngân riêng đã đặt PIN, không có màn dùng chung', r.status === 200 && r.body.some((p) => p.id === uid('linh.tran')) && !r.body.some((p) => p.id === uid('khu.thu.ngan')), r.body);
  ok('chọn chính màn dùng chung làm người đứng máy → 422', (await tn.post('/api/thu-ngan/operator', { userId: uid('khu.thu.ngan'), pin: '1234' })).status === 422);
  r = await tn.post('/api/thu-ngan/operator', { userId: uid('linh.tran'), pin: '9999' });
  ok('chọn người với PIN sai → 422 tại ô PIN', r.status === 422 && r.body.fields?.pin, r);
  for (let i = 0; i < 3; i++) await tn.post('/api/thu-ngan/operator', { userId: uid('linh.tran'), pin: '9999' });
  r = await tn.post('/api/thu-ngan/operator', { userId: uid('linh.tran'), pin: '9999' });
  ok('sai 5 lần liền → 423 khóa PIN 5 phút', r.status === 423 && /khóa 5 phút/.test(r.body.message), r);
  r = await tn.post('/api/thu-ngan/operator', { userId: uid('linh.tran'), pin: '1234' });
  ok('đang khóa thì PIN đúng cũng không vào được', r.status === 423, r);
  sql("UPDATE users SET pin_failed = 0, pin_locked_until = NULL WHERE username = 'linh.tran'; SELECT 1");
  r = await tn.post('/api/thu-ngan/operator', { userId: uid('linh.tran'), pin: '1234' });
  ok('hết khóa, PIN đúng → chọn được', r.status === 200 && r.body.fullName, r);
  ok('máy nhớ người đứng máy', (await tn.get('/api/thu-ngan/operator')).body?.id === uid('linh.tran'));

  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total }] });
  ok('thu tiền ghi người nhận là người đứng máy', r.status === 200 && sql(`SELECT received_by FROM payments WHERE invoice_id = ${inv.id}`) === uid('linh.tran'), r);
  ok('nhật ký ghi tên người đứng máy', sql(`SELECT user_id FROM audit_logs WHERE action = 'Thanh toán hóa đơn' AND ref_id = ${inv.id} ORDER BY id DESC LIMIT 1`) === uid('linh.tran'));

  await tn.del('/api/thu-ngan/operator');
  ok('rời máy → không còn người đứng máy', (await tn.get('/api/thu-ngan/operator')).body === null);

  await ensurePin('khoa.le');
  ok('thu ngân không xóa được PIN người khác → 403', (await linh.del(`/api/accounts/${uid('khoa.le')}/pin`)).status === 403);
  r = await ql.del(`/api/accounts/${uid('khoa.le')}/pin`);
  ok('quản lý xóa PIN của người quên mã', r.status === 204 && sql("SELECT pin_hash IS NULL FROM users WHERE username = 'khoa.le'") === '1', r);
  ok('người chưa có PIN không hiện trong danh sách đứng máy', !(await tn.get('/api/thu-ngan/operators')).body.some((p) => p.id === uid('khoa.le')));
  await ensurePin('tuan.nguyen');
  ok('danh sách quản lý duyệt có quản lý đã đặt PIN', (await tn.get('/api/thu-ngan/managers')).body.some((p) => p.id === uid('tuan.nguyen')));
}
await standAtCounter(tn.post);

/* ------------------------------------------------------------------ Việc 1: tiền khách đưa thiếu */
{
  const o = await servedOrder([1]);
  const inv = (await tn.post(`/api/thu-ngan/orders/${o.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
  let r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total, cashGiven: inv.total - 1000 }] });
  ok('pay: tiền đưa thiếu → 422 tại ô tiền khách đưa', r.status === 422 && r.body.fields?.['payments.0.cashGiven'], r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total, cashGiven: null }] });
  ok('pay: không nhập tiền đưa → coi như đưa vừa đủ → 200', r.status === 200 && r.body.status === 'paid', r);
}

/* ------------------------------------------------------------------ Việc 5: hủy món bếp đã làm */
{
  const o = await openOrder([1, 1, 1]);
  const [cooking, done, served] = o.items;
  await bep.post('/api/bep/items/start', { ids: [cooking.id, done.id, served.id] });
  await bep.post('/api/bep/items/complete', { ids: [done.id, served.id] });
  await bep.post('/api/bep/items/serve', { ids: [served.id] });
  let r = await tn.post(`/api/thu-ngan/items/${cooking.id}/cancel`, { reason: 'wrong_order', note: '' });
  ok('hủy món bếp đang làm → được, ghi là hủy sau khi làm', r.status === 200
    && sql(`SELECT CONCAT(status, ',', cancelled_after_cook) FROM order_items WHERE id = ${cooking.id}`) === 'cancelled,1', r);
  r = await tn.post(`/api/thu-ngan/items/${done.id}/cancel`, { reason: 'changed_mind', note: '' });
  ok('hủy món bếp đã làm xong → được', r.status === 200 && sql(`SELECT cancelled_after_cook FROM order_items WHERE id = ${done.id}`) === '1', r);
  ok('nhật ký ghi "Hủy món sau khi làm"', sql(`SELECT COUNT(*) FROM audit_logs WHERE action = 'Hủy món sau khi làm' AND ref_id IN (${cooking.id}, ${done.id})`) === '2');
  r = await tn.post(`/api/thu-ngan/items/${served.id}/cancel`, { reason: 'wrong_order', note: '' });
  ok('món đã mang ra → 409', r.status === 409 && /mang ra/.test(r.body.message), r);
  const inv = await invoiceOf(o.orderId);
  ok('hóa đơn chỉ còn món đã mang ra', inv.subtotal === o.items[2].price * o.items[2].qty && inv.lines.length === 1, inv);
  await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total }] });
}

/* ------------------------------------------------------------------ Việc 6: giảm giá */
const QL = uid('tuan.nguyen');
let paidInv;
{
  const o = await servedOrder([2, 1]);
  const inv = await invoiceOf(o.orderId);
  const sub = inv.subtotal;
  const ten = Math.floor((sub * 0.1) / 1000) * 1000;
  let r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 10, reason: 'abc' });
  ok('giảm giá: lý do dưới 5 ký tự → 422', r.status === 422 && r.body.fields?.reason, r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 10, reason: 'Khách quen của quán' });
  ok('giảm 10% → tự làm, làm tròn xuống 1.000đ', r.status === 200 && r.body.discount === ten && r.body.total === sub - ten
    && r.body.discountReason === 'Khách quen của quán' && r.body.discountApprovedBy === null, r.body);
  ok('mã QR chuyển khoản theo số sau giảm', r.body.transfer?.amount === sub - ten, r.body.transfer);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: sub }] });
  ok('thu theo số cũ (chưa giảm) → 422 chưa khớp', r.status === 422 && /chưa khớp/.test(r.body.message), r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 15, reason: 'Món ra chậm quá lâu' });
  ok('giảm 15% không có quản lý → 403', r.status === 403 && /quản lý duyệt/.test(r.body.message), r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 15, reason: 'Món ra chậm quá lâu', managerId: QL, managerPin: '0000' });
  ok('giảm 15%, PIN quản lý sai → 422 tại ô PIN quản lý', r.status === 422 && r.body.fields?.managerPin, r);
  sql("UPDATE users SET pin_failed = 0 WHERE username = 'tuan.nguyen'; SELECT 1");
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 15, reason: 'Món ra chậm quá lâu', managerId: QL, managerPin: '1234' });
  ok('giảm 15% có quản lý duyệt → được, ghi tên người duyệt', r.status === 200 && r.body.discount === Math.floor((sub * 0.15) / 1000) * 1000
    && r.body.discountApprovedBy === 'Nguyễn Anh Tuấn', r.body);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'amount', value: sub + 1000, reason: 'Thử giảm quá tay' });
  ok('giảm theo số tiền lớn hơn tổng → 422', r.status === 422 && r.body.fields?.value, r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'amount', value: 0, reason: '' });
  ok('gửi 0 → bỏ giảm giá', r.status === 200 && r.body.discount === 0 && r.body.total === sub && r.body.discountReason === null, r.body);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'amount', value: 20000, reason: 'Bù món ra nguội' });
  ok('giảm 20.000đ (dưới 10%) → tự làm', r.status === 200 && r.body.total === sub - 20000, r.body);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: sub - 20000 }] });
  ok('thu theo số sau giảm → được', r.status === 200 && r.body.status === 'paid', r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { kind: 'percent', value: 5, reason: 'Giảm sau khi thu' });
  ok('giảm giá hóa đơn đã thu → 409', r.status === 409, r);
  paidInv = r.status === 409 ? (await tn.get(`/api/thu-ngan/invoices/${inv.id}`)).body : null;
}

/* ------------------------------------------------------------------ Việc 7: hoàn tiền */
let pendingWalk;
{
  const o = await servedOrder([1, 1]);
  const unpaid = await invoiceOf(o.orderId);
  pendingWalk = { ...o, invoiceId: unpaid.id };
  let r = await tn.post(`/api/thu-ngan/invoices/${unpaid.id}/refund`, { reason: 'Khách đổi ý không ăn', managerId: QL, managerPin: '1234' });
  ok('hoàn tiền hóa đơn chưa thu → 409', r.status === 409 && /chưa thu/.test(r.body.message), r);

  const before = await revenueToday();
  r = await tn.post(`/api/thu-ngan/invoices/${paidInv.id}/refund`, { reason: 'Khách phàn nàn món', managerId: QL });
  ok('hoàn tiền không có PIN quản lý → 422 tại ô PIN quản lý', r.status === 422 && r.body.fields?.managerPin, r);
  r = await tn.post(`/api/thu-ngan/invoices/${paidInv.id}/refund`, { reason: 'Khách phàn nàn món', managerId: QL, managerPin: '1234' });
  ok('hoàn tiền có quản lý duyệt → Đã hoàn tiền', r.status === 200 && r.body.status === 'refunded' && r.body.refundApprovedBy === 'Nguyễn Anh Tuấn'
    && r.body.refundedBy === 'Trần Thùy Linh' && r.body.refundReason === 'Khách phàn nàn món', r.body);
  ok('ghi một dòng tiền âm cùng hình thức, tổng tiền của hóa đơn về 0',
    sql(`SELECT CONCAT(COUNT(*), ',', SUM(amount), ',', MIN(method)) FROM payments WHERE invoice_id = ${paidInv.id} AND amount < 0`) === `1,-${paidInv.total}.00,cash`
    && Number(sql(`SELECT SUM(amount) FROM payments WHERE invoice_id = ${paidInv.id}`)) === 0);
  ok('doanh thu hôm nay giảm đúng số đã hoàn', (await revenueToday()) === before - paidInv.total, [before, paidInv.total]);
  r = await tn.post(`/api/thu-ngan/invoices/${paidInv.id}/refund`, { reason: 'Hoàn lần nữa', managerId: QL, managerPin: '1234' });
  ok('hoàn lần nữa → 409', r.status === 409, r);
  ok('danh sách hóa đơn lọc được "Đã hoàn tiền"', (await tn.get('/api/thu-ngan/invoices?status=refunded')).body.items.some((x) => x.id === paidInv.id));
}

/* ------------------------------------------------------------------ Việc 8: khách bỏ về */
{
  const o = pendingWalk;
  const loss = o.items.reduce((s, i) => s + i.price * i.qty, 0);
  const before = await revenueToday();
  let r = await tn.post(`/api/thu-ngan/orders/${o.orderId}/walkout`, { note: 'Ra ngoài nghe điện thoại rồi đi luôn' });
  ok('khách bỏ về không có quản lý duyệt → 422', r.status === 422 && r.body.fields?.managerId, r);
  r = await tn.post(`/api/thu-ngan/orders/${o.orderId}/walkout`, { note: 'Ra ngoài nghe điện thoại rồi đi luôn', managerId: QL, managerPin: '1234' });
  ok('khách bỏ về có quản lý duyệt → đơn "Khách bỏ về", ghi số tiền mất', r.status === 200
    && sql(`SELECT CONCAT(status, ',', loss_amount, ',', loss_approved_by) FROM orders WHERE id = ${o.orderId}`) === `walked_out,${loss}.00,${QL}`, r);
  ok('bàn trở về trống', sql(`SELECT status FROM dining_tables WHERE id = ${o.tableId}`) === 'available');
  ok('hóa đơn chưa thu của đơn bị hủy, lý do "Khách bỏ về"', sql(`SELECT CONCAT(status, '|', cancel_reason) FROM invoices WHERE id = ${o.invoiceId}`).startsWith('cancelled|Khách bỏ về'));
  ok('doanh thu không đổi', (await revenueToday()) === before);
  ok('lịch sử đơn lọc được "Khách bỏ về"', (await tn.get('/api/thu-ngan/orders?status=walked_out')).body.items.some((x) => x.id === o.orderId));

  const fresh = await openOrder([1]);
  r = await tn.post(`/api/thu-ngan/orders/${fresh.orderId}/walkout`, { note: '', managerId: QL, managerPin: '1234' });
  ok('đơn chưa có món bếp làm → 409, dùng Hủy đơn', r.status === 409 && /Hủy đơn/.test(r.body.message), r);
  await tn.post(`/api/thu-ngan/orders/${fresh.orderId}/cancel`, { reason: 'left', note: '' });
}

/* ------------------------------------------------------------------ Việc 9: chia đều (tách theo món đã bỏ) */
{
  const o = await servedOrder([3]);
  const inv = await invoiceOf(o.orderId);
  const many = Array.from({ length: 13 }, () => ({ method: 'cash', amount: 1000 }));
  let r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: many });
  ok('13 khoản thu → 422 (tối đa 12)', r.status === 422 && /12 khoản/.test(r.body.fields?.payments ?? ''), r);
  const part = Math.floor(inv.total / 3 / 1000) * 1000;
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [
    { method: 'cash', amount: part }, { method: 'transfer', amount: part }, { method: 'cash', amount: inv.total - 2 * part }] });
  ok('chia đều 3 người (phần lẻ dồn người cuối) → thu được', r.status === 200 && r.body.status === 'paid' && r.body.payments.length === 3, r);
}

/* ------------------------------------------------------------------ Việc 10: kết ca kiểm két */
{
  const e0 = (await tn.get('/api/thu-ngan/cash-count/expected')).body;
  ok('két phải có = để lại + thu − hoàn', e0.expected === e0.openingFloat + e0.cashIn - e0.cashRefund, e0);
  const counted0 = Math.max(e0.expected, 200000);
  let r = await tn.post('/api/thu-ngan/cash-count', { counted: counted0, leftFloat: 200000, note: '' });
  ok('kết ca: ghi chênh lệch = đếm được − phải có', r.status === 200 && r.body.diff === counted0 - e0.expected && r.body.countedBy === 'Trần Thùy Linh', r);
  await new Promise((res) => setTimeout(res, 1100)); // khoản thu sau phải khác giây với lần kết ca
  let e = (await tn.get('/api/thu-ngan/cash-count/expected')).body;
  ok('lần sau tính từ lần kết ca trước, tiền để lại thành tiền đầu ca', e.openingFloat === 200000 && e.cashIn === 0 && e.expected === 200000, e);

  const a = await servedOrder([1]);
  const invA = await invoiceOf(a.orderId);
  await tn.post(`/api/thu-ngan/invoices/${invA.id}/pay`, { payments: [{ method: 'cash', amount: invA.total }] });
  const b = await servedOrder([1]);
  const invB = await invoiceOf(b.orderId);
  await tn.post(`/api/thu-ngan/invoices/${invB.id}/pay`, { payments: [{ method: 'cash', amount: invB.total }] });
  await tn.post(`/api/thu-ngan/invoices/${invB.id}/refund`, { reason: 'Khách đổi ý', managerId: QL, managerPin: '1234' });
  const c = await servedOrder([1]);
  const invC = await invoiceOf(c.orderId);
  await tn.post(`/api/thu-ngan/invoices/${invC.id}/pay`, { payments: [{ method: 'transfer', amount: invC.total }] });
  e = (await tn.get('/api/thu-ngan/cash-count/expected')).body;
  ok('tiền mặt thu và hoàn được tính, chuyển khoản không tính vào két', e.cashIn === invA.total + invB.total && e.cashRefund === invB.total
    && e.expected === 200000 + invA.total, { e, a: invA.total, b: invB.total });

  r = await tn.post('/api/thu-ngan/cash-count', { counted: -1, leftFloat: 0, note: '' });
  ok('số đếm được âm → 422', r.status === 422 && r.body.fields?.counted, r);
  r = await tn.post('/api/thu-ngan/cash-count', { counted: 100000, leftFloat: 200000, note: '' });
  ok('tiền để lại lớn hơn số đếm được → 422', r.status === 422 && r.body.fields?.leftFloat, r);
  r = await tn.post('/api/thu-ngan/cash-count', { counted: e.expected - 5000, leftFloat: 200000, note: 'Thối nhầm cho khách' });
  ok('đếm thiếu 5.000đ → chênh lệch −5.000', r.status === 200 && r.body.diff === -5000 && r.body.note === 'Thối nhầm cho khách', r);
  ok('nhật ký ghi "thiếu 5.000 đ"', /thiếu 5\.000 đ/.test(sql(`SELECT detail FROM audit_logs WHERE action = 'Kết ca kiểm két' ORDER BY id DESC LIMIT 1`)));
  const list = (await tn.get('/api/thu-ngan/cash-counts')).body;
  ok('danh sách kết ca hôm nay, mới nhất trước', list.length >= 2 && list[0].id === r.body.id, list.map((x) => x.id));
}

fakeClockOut();
restoreHours();
console.log(`\n${pass} PASS, ${fail} FAIL`);
