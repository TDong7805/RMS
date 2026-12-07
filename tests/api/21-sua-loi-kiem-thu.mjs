// [21-sua-loi-kiem-thu.mjs] Sửa các lỗi mức Cao của đợt kiểm thử (07/12/2026):
//  KT-01: bếp không hoàn tác món khi bàn đã lập hóa đơn; thu tiền chặn khi đơn còn món chưa xong.
//  KT-02: nhân viên đã xóa tài khoản vẫn có dòng lương cho giờ đã làm trong kỳ; thu ngân sửa được giờ ra còn thiếu của họ.
//  KT-03: Quản lý hủy hóa đơn ĐÃ THANH TOÁN (kèm lý do) → đơn mở lại, thu ngân lập hóa đơn đúng rồi thu lại.
// (KT-04 — chặn gửi lại mã khuôn mặt đăng ký — nằm trong 13-phuc-vu-cham-cong.mjs.)
import { BASE, sql, fakeClockIn } from '../lib/env.mjs';

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH'), del: call('DELETE') };
}
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);

sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
fakeClockIn(['cashier', 'kitchen']);
const cashier = await login('khu.thu.ngan');
const bep = await login('khu.bep');
const ql = await login('tuan.nguyen');
const tnSelf = await login('linh.tran');

const freeTable = () => sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id DESC LIMIT 1`);
const token = (id) => sql(`SELECT qr_token FROM dining_tables WHERE id=${id}`);

/** Mở bàn, gọi 1 món qua QR, bếp hoàn thành. Trả {table, orderId, itemId}. */
async function servedTable() {
  const table = freeTable();
  await cashier.post(`/api/thu-ngan/tables/${table}/open`, {});
  const menu = (await pub(token(table) + '/menu')).body;
  const dish = menu.dishes.find((d) => !d.soldOut && !d.groupId);
  await pub(token(table) + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
  const orderId = sql(`SELECT id FROM orders WHERE table_id=${table} AND status='open'`);
  const itemId = sql(`SELECT id FROM order_items WHERE order_id=${orderId} LIMIT 1`);
  await bep.post('/api/bep/items/complete', { ids: [itemId] });
  return { table, orderId, itemId };
}

/* ---------------------------------------------------------------- KT-01 */
const A = await servedTable();
let r = await cashier.post(`/api/thu-ngan/orders/${A.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
ok('KT-01 chuẩn bị: lập hóa đơn', r.status === 200, r);
const invA = r.body;
r = await bep.post(`/api/bep/items/${A.itemId}/undo`, {});
ok('KT-01: bếp hoàn tác món khi đã lập hóa đơn → chặn', r.status === 409 && /đã lập hóa đơn/.test(r.body?.message), r);
ok('KT-01: món vẫn "Đã xong"', sql(`SELECT status FROM order_items WHERE id=${A.itemId}`) === 'done');
// Món bị đưa lại bếp bằng đường khác (giả lập) → thu tiền phải chặn.
sql(`UPDATE order_items SET status='cooking' WHERE id=${A.itemId}; SELECT 1`);
r = await cashier.post(`/api/thu-ngan/invoices/${invA.id}/pay`, { payments: [{ method: 'cash', amount: invA.total }] });
ok('KT-01: thu tiền khi đơn còn món đang làm → chặn', r.status === 409 && /chưa xong/.test(r.body?.message), r);
sql(`UPDATE order_items SET status='done' WHERE id=${A.itemId}; SELECT 1`);
r = await cashier.post(`/api/thu-ngan/invoices/${invA.id}/pay`, { payments: [{ method: 'cash', amount: invA.total }] });
ok('KT-01: món xong hết → thu tiền được', r.status === 200 && r.body.status === 'paid', r);

/* ---------------------------------------------------------------- KT-03 */
const voidUrl = (id) => `/api/quan-ly/hoa-don/${id}/huy`;
r = await cashier.post(voidUrl(invA.id), { reason: 'Thu ngân thử hủy' });
ok('KT-03: màn thu ngân gọi API hủy hóa đơn đã thu → 403', r.status === 403, r);
r = await tnSelf.post(voidUrl(invA.id), { reason: 'Thu ngân thử hủy' });
ok('KT-03: tài khoản thu ngân riêng → 403', r.status === 403, r);
r = await ql.post(voidUrl(invA.id), { reason: 'abc' });
ok('KT-03: lý do dưới 5 ký tự → 422', r.status === 422 && r.body?.fields?.reason, r);

// Bàn đã có khách mới → không mở lại đơn cũ được.
r = await cashier.post(`/api/thu-ngan/tables/${A.table}/open`, {});
const newOrder = sql(`SELECT id FROM orders WHERE table_id=${A.table} AND status='open'`);
r = await ql.post(voidUrl(invA.id), { reason: 'Thu nhầm hình thức thanh toán' });
ok('KT-03: bàn đang có khách khác → chặn', r.status === 409 && /đang có khách khác/.test(r.body?.message), r);
await cashier.post(`/api/thu-ngan/orders/${newOrder}/close`, {});

r = await ql.post(voidUrl(invA.id), { reason: 'Thu nhầm hình thức thanh toán' });
ok('KT-03: Quản lý hủy hóa đơn đã thanh toán', r.status === 200 && r.body.status === 'cancelled', r);
ok('KT-03: đơn mở lại, bàn có khách', sql(`SELECT CONCAT(o.status,'/',t.status) FROM orders o JOIN dining_tables t ON t.id=o.table_id WHERE o.id=${A.orderId}`) === 'open/occupied');
ok('KT-03: thu ngân nhận thông báo', Number(sql(`SELECT COUNT(*) FROM notifications WHERE title LIKE 'Hóa đơn ${invA.code}%'`)) > 0);
ok('KT-03: ghi nhật ký', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Hủy hóa đơn đã thanh toán' AND ref_id=${invA.id}`)) === 1);
const list = (await ql.get(`/api/thu-ngan/invoices?keyword=${invA.code}`)).body;
ok('KT-03: hóa đơn đã hủy không còn tính vào "đã thu"', list.items.some((x) => x.id === invA.id && x.status === 'cancelled') && list.paidTotal === 0, list);
r = await ql.post(voidUrl(invA.id), { reason: 'Hủy lần hai thử' });
ok('KT-03: hủy lại hóa đơn đã hủy → chặn', r.status === 409, r);

r = await cashier.post(`/api/thu-ngan/orders/${A.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
ok('KT-03: thu ngân lập hóa đơn mới cho đơn mở lại', r.status === 200 && r.body.total === invA.total, r);
const invB = r.body;
r = await ql.post(voidUrl(invB.id), { reason: 'Hóa đơn chưa thu thử' });
ok('KT-03: hóa đơn chưa thanh toán → Quản lý không dùng API này', r.status === 409, r);
r = await cashier.post(`/api/thu-ngan/invoices/${invB.id}/pay`, { payments: [{ method: 'transfer', amount: invB.total, transactionRef: 'FT123' }] });
ok('KT-03: thu lại đúng hình thức → đơn hoàn tất', r.status === 200 && sql(`SELECT status FROM orders WHERE id=${A.orderId}`) === 'completed', r);

/* ---------------------------------------------------------------- KT-02 */
{
  const role = sql(`SELECT id FROM roles WHERE code='waiter'`);
  const hash = sql(`SELECT password_hash FROM users WHERE username='nam.hoang'`);
  const SUF = Date.now().toString().slice(-6);
  sql(`INSERT INTO users (username, password_hash, full_name, email, role_id, status, must_change_password, hourly_rate)
       VALUES ('kt02.${SUF}', '${hash}', 'Nhân viên nghỉ KT02', 'kt02.${SUF}@rms.test', ${role}, 'active', 0, 30000); SELECT 1`);
  const uid = sql(`SELECT id FROM users WHERE username='kt02.${SUF}'`);
  const me = sql(`SELECT id FROM users WHERE username='tuan.nguyen'`);
  sql(`INSERT INTO attendances (user_id, work_date, check_in, check_out, source, created_by, created_at) VALUES
       (${uid}, '2025-01-10', '2025-01-10 08:00:00', '2025-01-10 16:00:00', 'manual', ${me}, NOW()),
       (${uid}, '2025-01-11', '2025-01-11 08:00:00', NULL, 'manual', ${me}, NOW()); SELECT 1`);
  const missing = sql(`SELECT id FROM attendances WHERE user_id=${uid} AND check_out IS NULL`);
  r = await ql.del(`/api/accounts/${uid}`);
  ok('KT-02 chuẩn bị: xóa tài khoản nhân viên đã nghỉ', r.status === 204 || r.status === 200, r);

  r = await tnSelf.post('/api/thu-ngan/payroll', { name: 'Kỳ KT-02', startDate: '2025-01-01', endDate: '2025-01-31' });
  ok('KT-02: tạo kỳ lương', r.status === 200, r);
  const period = r.body.period;
  let line = r.body.lines.find((l) => l.userId === uid);
  ok('KT-02: người đã nghỉ vẫn có dòng lương (8 giờ × 30.000)', line && line.hours === 8 && line.total === 240000, r.body.lines.map((l) => l.userName));
  r = await tnSelf.post(`/api/thu-ngan/payroll/${period.id}/close`, {});
  ok('KT-02: còn dòng thiếu giờ ra → chưa chốt được', r.status === 409 && /thiếu giờ ra/.test(r.body?.message), r);
  r = await tnSelf.put(`/api/thu-ngan/attendance/${missing}`, { userId: uid, date: '2025-01-11', checkIn: '08:00', checkOut: '12:00', note: 'Bổ sung giờ ra (KT-02)' });
  ok('KT-02: thu ngân sửa giờ ra của người đã nghỉ', r.status === 200, r);
  r = await tnSelf.post('/api/thu-ngan/attendance', { userId: uid, date: '2025-01-12', checkIn: '08:00', checkOut: '12:00', note: 'Thêm mới' });
  ok('KT-02: không thêm chấm công MỚI cho người đã nghỉ', r.status === 422 && r.body?.fields?.userId, r);
  r = await tnSelf.post(`/api/thu-ngan/payroll/${period.id}/close`, {});
  line = r.body?.lines?.find((l) => l.userId === uid);
  ok('KT-02: chốt kỳ, người đã nghỉ được trả 12 giờ', r.status === 200 && line?.hours === 12 && line.total === 360000, r);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
