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

/** Mở một bàn trống, gọi `qtys.length` món (số lượng theo qtys) qua QR, bếp làm xong. Trả { tableId, orderId, items, dishes }. */
async function servedOrder(qtys = [1]) {
  const t = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.qr_token IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.id LIMIT 1`);
  const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${t}`);
  await tn.post(`/api/thu-ngan/tables/${t}/open`, {});
  const dishes = (await pub(token + '/menu')).body.dishes.filter((d) => !d.soldOut);
  const sent = await pub(token + '/orders', { items: qtys.map((qty, i) => ({ dishId: dishes[i].id, qty })) });
  if (!sent.body?.items) throw new Error("gọi món lỗi: " + JSON.stringify(sent));
  const ids = sent.body.items.map((i) => i.id);
  await bep.post('/api/bep/items/start', { ids });
  await bep.post('/api/bep/items/complete', { ids });
  return { tableId: Number(t), token, orderId: sent.body.id, items: sent.body.items, dishes };
}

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

fakeClockOut();
restoreHours();
console.log(`\n${pass} PASS, ${fail} FAIL`);
