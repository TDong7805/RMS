// [28-ma-pin-thu-ngan.mjs] Mã PIN người đứng máy (V43, 14/12/2026).
//  Máy quầy dùng chung: thu tiền / mở ca / kết ca két phải chọn tên thu ngân (KT-09). Bật cashier.require_pin thì kèm
//  mã PIN 4 số của người đó. Thu ngân tự đặt PIN ở /api/toi/pin (cần mật khẩu), chỉ lưu bản băm; sai 5 lần → chặn PIN
//  của người đó 10 phút. Quản lý bật / tắt và xóa PIN của thu ngân ở /api/settings/cashier-pin.
//  Seed dev: linh.tran 1357, khoa.le 2468, cấu hình tắt. Bộ trả lại đúng như seed khi xong.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('28');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT') };
}
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);

sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
fakeClockIn(['cashier', 'kitchen']);
const tn = await login('khu.thu.ngan');
const bep = await login('khu.bep');
const ql = await login('tuan.nguyen');
const waiter = await login('nam.hoang');
const linh = await login('linh.tran');
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'");
const KHOA_ID = sql("SELECT id FROM users WHERE username='khoa.le'");
const KHOA_SEED_HASH = sql(`SELECT IFNULL(cashier_pin_hash,'') FROM users WHERE id=${KHOA_ID}`);
const POLICY = '/api/settings/cashier-pin';
const CS = '/api/thu-ngan/cash-sessions';
const auditCount = (where) => Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE ${where}`));
const ON_LOG = "action='Bật nhập mã PIN thu ngân'";
const SET_LOG = `action IN ('Đặt mã PIN thu ngân','Đổi mã PIN thu ngân','Xóa mã PIN thu ngân') AND ref_id=${LINH_ID}`;
const CLEAR_LOG = `action='Xóa mã PIN thu ngân' AND ref_id=${KHOA_ID}`;
const onLog0 = auditCount(ON_LOG), setLog0 = auditCount(SET_LOG), clearLog0 = auditCount(CLEAR_LOG);

const freeTable = () => sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = (id) => sql(`SELECT qr_token FROM dining_tables WHERE id=${id}`);
async function invoice() {
  const table = freeTable();
  const opened = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
  const menu = await pub(token(table) + '/menu');
  if (!menu.body?.dishes) throw new Error(`Không lấy được thực đơn bàn ${table}: mở bàn ${opened.status}, thực đơn ${menu.status} ${JSON.stringify(menu.body)}`);
  const dish = menu.body.dishes.find((d) => !d.soldOut && !d.groupId);
  await pub(token(table) + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
  const orderId = sql(`SELECT id FROM orders WHERE table_id=${table} AND status='open'`);
  const itemId = sql(`SELECT id FROM order_items WHERE order_id=${orderId} LIMIT 1`);
  await bep.post('/api/bep/items/complete', { ids: [itemId] });
  return (await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
}
const pay = (inv, cashierId, cashierPin) =>
  tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId, cashierPin, payments: [{ method: 'transfer', amount: inv.total, transactionRef: 'FT28' }] });
const status = (inv) => sql(`SELECT status FROM invoices WHERE id=${inv.id}`);

/* ---------------- Cấu hình (Quản lý) */
let r = await ql.get(POLICY);
const row = (b, id) => (b?.cashiers ?? []).find((c) => c.id === id);
ok('Quản lý xem cấu hình: mặc định tắt, seed linh / khoa đã có PIN', r.status === 200 && r.body.required === false
  && row(r.body, LINH_ID)?.hasPin === true && row(r.body, KHOA_ID)?.hasPin === true, r.body);
ok('danh sách không có tài khoản máy quầy dùng chung', !(r.body.cashiers ?? []).some((c) => /khu|Máy quầy/i.test(c.name)), r.body.cashiers);
r = await tn.get(POLICY);
ok('máy quầy không xem cấu hình PIN → 403', r.status === 403, r.status);
r = await waiter.put(POLICY, { required: true });
ok('phục vụ không bật được → 403', r.status === 403, r.status);
r = await ql.put(POLICY, {});
ok('thiếu giá trị bật / tắt → 422', r.status === 422 && r.body?.fields?.required, r);
r = await tn.get('/api/thu-ngan/cashiers');
ok('danh sách thu ngân ở quầy: chưa bắt PIN, có cờ đã đặt PIN', r.status === 200 && r.body.required === true && r.body.pinRequired === false
  && r.body.items.find((c) => c.id === LINH_ID)?.hasPin === true, r.body);

/* ---------------- Thu ngân tự đặt PIN (Cổng nhân viên → Hồ sơ) */
r = await linh.get('/api/toi/pin');
ok('linh xem PIN của mình: đã đặt', r.status === 200 && r.body.applicable === true && r.body.set === true && r.body.required === false, r.body);
r = await waiter.get('/api/toi/pin');
ok('phục vụ: không áp dụng PIN', r.status === 200 && r.body.applicable === false, r.body);
r = await waiter.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '5820', confirmPin: '5820' });
ok('phục vụ đặt PIN → 409', r.status === 409, r);
r = await ql.get('/api/toi/pin');
ok('Quản lý không vào được /api/toi → 403', r.status === 403, r.status);
r = await linh.put('/api/toi/pin', { currentPassword: 'SaiMatKhau1', pin: '5820', confirmPin: '5820' });
ok('đặt PIN sai mật khẩu → 422', r.status === 422 && r.body?.fields?.currentPassword, r);
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '1234', confirmPin: '1234' });
ok('PIN liên tiếp 1234 → 422 dễ đoán', r.status === 422 && /dễ đoán/.test(r.body?.fields?.pin ?? ''), r);
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '9999', confirmPin: '9999' });
ok('PIN lặp 9999 → 422', r.status === 422 && r.body?.fields?.pin, r);
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '58a', confirmPin: '58a' });
ok('PIN không đủ 4 số → 422', r.status === 422 && /4 chữ số/.test(r.body?.fields?.pin ?? ''), r);
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '5820', confirmPin: '5821' });
ok('nhập lại không khớp → 422', r.status === 422 && r.body?.fields?.confirmPin, r);
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '5820', confirmPin: '5820' });
ok('đổi PIN thành công', r.status === 200 && r.body.set === true && r.body.setAt, r.body);
ok('CSDL chỉ lưu bản băm', /^\$2[aby]\$/.test(sql(`SELECT cashier_pin_hash FROM users WHERE id=${LINH_ID}`)));

/* ---------------- Tắt PIN: thu tiền như cũ */
const A = await invoice();
r = await pay(A, LINH_ID);
ok('đang tắt: chọn tên là thu được, không cần PIN', r.status === 200 && r.body.status === 'paid', r);

/* ---------------- Bật PIN */
r = await ql.put(POLICY, { required: true });
ok('Quản lý bật nhập mã PIN', r.status === 200 && r.body.required === true, r.body);
ok('nhật ký ghi bật', auditCount(ON_LOG) === onLog0 + 1);
r = await tn.get('/api/thu-ngan/cashiers');
ok('máy quầy biết phải nhập PIN', r.body.pinRequired === true, r.body);
r = await linh.get('/api/toi/pin');
ok('hồ sơ thu ngân biết đang bắt PIN', r.body.required === true, r.body);

const B = await invoice();
r = await pay(B, LINH_ID);
ok('không kèm PIN → 422 ở ô PIN', r.status === 422 && /mã PIN/.test(r.body?.fields?.cashierPin ?? ''), r);
r = await pay(B, LINH_ID, '1357');
ok('PIN cũ (seed) → 422, còn 4 lần', r.status === 422 && /còn 4 lần/.test(r.body?.fields?.cashierPin ?? ''), r);
ok('PIN sai không thu tiền', status(B) === 'unpaid');
r = await pay(B, LINH_ID, '5820');
ok('PIN đúng → thu được, phiếu ghi đúng người', r.status === 200 && r.body.status === 'paid'
  && sql(`SELECT DISTINCT received_by FROM payments WHERE invoice_id=${B.id}`) === LINH_ID && sql(`SELECT cashier_id FROM invoices WHERE id=${B.id}`) === LINH_ID, r);
r = await pay(B, KHOA_ID, '5820');
ok('hóa đơn đã thu không thu lại được', r.status !== 200, r.status);

/* ---------------- Quản lý xóa PIN của một thu ngân */
r = await ql.post(`${POLICY}/${KHOA_ID}/clear`);
ok('Quản lý xóa PIN của khoa', r.status === 200 && row(r.body, KHOA_ID)?.hasPin === false, r.body);
ok('nhật ký ghi xóa PIN', auditCount(CLEAR_LOG) === clearLog0 + 1);
r = await ql.post(`${POLICY}/999999/clear`);
ok('thu ngân không tồn tại → 404', r.status === 404, r);
r = await ql.post(`${POLICY}/${sql("SELECT id FROM users WHERE username='khu.thu.ngan'")}/clear`);
ok('tài khoản máy quầy dùng chung không có PIN → 404', r.status === 404, r);
const C = await invoice();
r = await pay(C, KHOA_ID, '2468');
ok('thu ngân chưa có PIN → 422 hướng dẫn đặt PIN', r.status === 422 && /chưa đặt mã PIN/.test(r.body?.fields?.cashierPin ?? ''), r);

/* ---------------- Sai 5 lần: chặn PIN của đúng người đó (khoa), người khác vẫn thu được */
sql(`UPDATE users SET cashier_pin_hash=(SELECT h FROM (SELECT cashier_pin_hash h FROM users WHERE id=${LINH_ID}) x) WHERE id=${KHOA_ID}; SELECT 1`);
for (let i = 1; i <= 4; i++) await pay(C, KHOA_ID, '0000');
r = await pay(C, KHOA_ID, '0000');
ok('sai lần thứ 5 → báo đã tạm chặn', r.status === 422 && /tạm chặn/.test(r.body?.fields?.cashierPin ?? ''), r);
r = await pay(C, KHOA_ID, '5820');
ok('đang bị chặn thì PIN đúng cũng → 429', r.status === 429 && /quá nhiều lần/.test(r.body?.message ?? ''), r);
r = await pay(C, LINH_ID, '5820');
ok('thu ngân khác không bị chặn theo', r.status === 200 && r.body.status === 'paid', r);

/* ---------------- Mở ca / kết ca két cũng cần PIN */
r = await tn.get(CS + '/current');
ok('chưa có ca két đang mở', r.status === 200 && r.body.session === null, r.body);
r = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID });
ok('mở ca không kèm PIN → 422', r.status === 422 && r.body?.fields?.cashierPin, r);
r = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID, cashierPin: '5820' });
ok('mở ca có PIN đúng → ghi người mở', r.status === 200 && sql(`SELECT opened_by FROM cash_sessions WHERE id=${r.body.id}`) === LINH_ID, r);
const S = r.body;
// BUG-004: đã có ca mở thì PIN đúng hay sai cũng cùng một câu trả lời — mở ca không còn là cách dò PIN.
r = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID, cashierPin: '5820' });
const r2 = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID, cashierPin: '0000' });
ok('BUG-004: đang có ca mở → PIN đúng và PIN sai cùng báo "Đang có ca két chưa kết", không tính lần thử', r.status === 409 && r2.status === 409
  && r.body?.message === r2.body?.message && /chưa kết/.test(r.body?.message ?? ''), [r, r2]);
r = await tn.post(`${CS}/${S.id}/close`, { countedCash: 0, cashierId: LINH_ID, cashierPin: '1111' });
ok('kết ca PIN sai → 422', r.status === 422 && /không đúng/.test(r.body?.fields?.cashierPin ?? ''), r);
r = await tn.post(`${CS}/${S.id}/close`, { countedCash: 0, cashierId: LINH_ID, cashierPin: '5820' });
ok('kết ca có PIN đúng', r.status === 200 && r.body.status === 'closed', r);

/* ---------------- BUG-004: gửi đồng thời nhiều PIN sai — chỉ tối đa 5 lần được so, còn lại 429 */
const E = await invoice();
const burst = await Promise.all(Array.from({ length: 20 }, (_, i) => pay(E, LINH_ID, String(1000 + i * 7).slice(0, 4))));
const checked = burst.filter((x) => x.status === 422).length, limited = burst.filter((x) => x.status === 429).length;
ok('BUG-004: 20 PIN sai gửi đồng thời → tối đa 5 lần được kiểm, còn lại 429', checked <= 5 && checked + limited === 20, { checked, limited });
ok('BUG-004: hóa đơn không bị thu', status(E) === 'unpaid');

/* ---------------- Xóa PIN của mình */
r = await linh.post('/api/toi/pin/remove', { currentPassword: '' });
ok('xóa PIN thiếu mật khẩu → 422', r.status === 422 && r.body?.fields?.currentPassword, r);
r = await linh.post('/api/toi/pin/remove', { currentPassword: 'Rms@2026' });
ok('xóa PIN của mình', r.status === 200 && r.body.set === false, r.body);
ok('nhật ký đổi / xóa PIN của linh', auditCount(SET_LOG) === setLog0 + 2);

/* ---------------- Trả lại như seed */
r = await linh.put('/api/toi/pin', { currentPassword: 'Rms@2026', pin: '1357', confirmPin: '1357' });
ok('đặt lại PIN seed cho linh', r.status === 200 && r.body.set === true, r.body);
sql(`UPDATE users SET cashier_pin_hash=${KHOA_SEED_HASH ? `'${KHOA_SEED_HASH}'` : 'NULL'}, cashier_pin_set_at=${KHOA_SEED_HASH ? 'NOW()' : 'NULL'} WHERE id=${KHOA_ID}; SELECT 1`);
r = await ql.put(POLICY, { required: false });
ok('tắt lại nhập mã PIN', r.status === 200 && r.body.required === false, r.body);
const D = await invoice();
r = await pay(D, KHOA_ID);
ok('tắt rồi: chọn tên là thu được (kể cả người đang bị chặn PIN)', r.status === 200 && r.body.status === 'paid', r);
r = await pay(E, KHOA_ID);
ok('dọn: thu hóa đơn của bước gửi đồng thời', r.status === 200 && r.body.status === 'paid', r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
