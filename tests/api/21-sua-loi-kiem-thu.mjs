// [21-sua-loi-kiem-thu.mjs] Sửa các lỗi mức Cao của đợt kiểm thử (07/12/2026):
//  KT-01: bếp không hoàn tác món khi bàn đã lập hóa đơn; thu tiền chặn khi đơn còn món chưa xong.
//  KT-02: nhân viên đã xóa tài khoản vẫn có dòng lương cho giờ đã làm trong kỳ; thu ngân sửa được giờ ra còn thiếu của họ.
//  KT-03: Quản lý hủy hóa đơn ĐÃ THANH TOÁN (kèm lý do) → đơn mở lại, thu ngân lập hóa đơn đúng rồi thu lại.
// (KT-04 — chặn gửi lại mã khuôn mặt đăng ký — nằm trong 13-phuc-vu-cham-cong.mjs.)
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('21'); // chạy giờ nào cũng gửi món được (trả lại giờ mở cửa khi xong)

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
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'"); // KT-09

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
r = await cashier.post(`/api/thu-ngan/invoices/${invA.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: invA.total }] });
ok('KT-01: thu tiền khi đơn còn món đang làm → chặn', r.status === 409 && /chưa xong/.test(r.body?.message), r);
sql(`UPDATE order_items SET status='done' WHERE id=${A.itemId}; SELECT 1`);
r = await cashier.post(`/api/thu-ngan/invoices/${invA.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: invA.total }] });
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
r = await cashier.post(`/api/thu-ngan/invoices/${invB.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: invB.total, transactionRef: 'FT123' }] });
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
  ok('KT-16: deleted_at theo giờ nhà hàng (+07:00)', Number(sql(`SELECT ABS(TIMESTAMPDIFF(MINUTE, deleted_at, UTC_TIMESTAMP() + INTERVAL 7 HOUR)) FROM users WHERE id=${uid}`)) <= 2,
    sql(`SELECT deleted_at FROM users WHERE id=${uid}`));

  r = await tnSelf.post('/api/thu-ngan/payroll', { name: 'Kỳ KT-02', startDate: '2025-01-01', endDate: '2025-01-31' });
  ok('KT-02: tạo kỳ lương', r.status === 200, r);
  const period = r.body.period;
  let line = r.body.lines.find((l) => l.userId === uid);
  ok('KT-02: người đã nghỉ vẫn có dòng lương (8 giờ × 30.000)', line && line.hours === 8 && line.total === 240000, r.body.lines.map((l) => l.userName));
  ok('KT-07: thu ngân không thấy dòng lương Quản lý', !r.body.lines.some((l) => l.username === 'tuan.nguyen'), r.body.lines.map((l) => l.username));
  r = await tnSelf.post(`/api/quan-ly/bang-luong/${period.id}/chot`, {});
  ok('KT-07: thu ngân chốt kỳ → 403', r.status === 403, r.status);
  r = await ql.post(`/api/quan-ly/bang-luong/${period.id}/chot`, {});
  ok('KT-02: còn dòng thiếu giờ ra → chưa chốt được', r.status === 409 && /thiếu giờ ra/.test(r.body?.message), r);
  r = await tnSelf.put(`/api/thu-ngan/attendance/${missing}`, { userId: uid, date: '2025-01-11', checkIn: '08:00', checkOut: '12:00', note: 'Bổ sung giờ ra (KT-02)' });
  ok('KT-02: thu ngân sửa giờ ra của người đã nghỉ', r.status === 200, r);
  r = await tnSelf.post('/api/thu-ngan/attendance', { userId: uid, date: '2025-01-12', checkIn: '08:00', checkOut: '12:00', note: 'Thêm mới' });
  ok('KT-02: không thêm chấm công MỚI cho người đã nghỉ', r.status === 422 && r.body?.fields?.userId, r);
  r = await ql.post(`/api/quan-ly/bang-luong/${period.id}/chot`, {});
  line = r.body?.lines?.find((l) => l.userId === uid);
  ok('KT-02: chốt kỳ, người đã nghỉ được trả 12 giờ', r.status === 200 && line?.hours === 12 && line.total === 360000, r);
}

/* ---------------------------------------------------------------- KT-11 */
{
  const t = freeTable();
  await cashier.post(`/api/thu-ngan/tables/${t}/open`, {});
  const menu = (await pub(token(t) + '/menu')).body;
  const dish = menu.dishes.find((d) => !d.soldOut && !d.groupId);
  r = await pub(token(t) + '/orders', { items: [{ dishId: dish.id, qty: 1.5 }] });
  ok('KT-11: số lượng 1.5 → 422 tại ô số lượng', r.status === 422 && r.body?.fields?.['items.0.qty'], r);
  ok('KT-11: không tạo món nào', Number(sql(`SELECT COUNT(*) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.table_id=${t} AND o.status='open'`)) === 0);
  const o = sql(`SELECT id FROM orders WHERE table_id=${t} AND status='open'`);
  if (o) await cashier.post(`/api/thu-ngan/orders/${o}/close`, {});
}

/* ---------------------------------------------------------------- KT-05, KT-08, KT-09 */
{
  const C = await servedTable();
  // KT-05: đơn gắn lịch đặt bàn "Đã đến".
  sql(`INSERT INTO reservations (code, customer_name, phone, guests, reserved_at, area_id, status, source)
       SELECT CONCAT('KT05-', ${C.orderId}), 'Khách KT05', '0901234567', 2, NOW(), area_id, 'seated', 'phone' FROM dining_tables WHERE id=${C.table};
       UPDATE orders SET reservation_id = LAST_INSERT_ID() WHERE id=${C.orderId}; SELECT 1`);
  const resId = sql(`SELECT reservation_id FROM orders WHERE id=${C.orderId}`);
  r = await cashier.post(`/api/thu-ngan/orders/${C.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
  const inv = r.body;
  ok('KT-08 chuẩn bị: hóa đơn có VAT đã gồm', r.status === 200 && inv.vatPercent === 8 && inv.vatIncluded === Math.round((inv.total * 8) / 108), inv);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount: Math.floor(inv.subtotal * 0.5), reason: 'Khách quen lâu năm' });
  // V42: giảm quá mức thì cần mã duyệt của Quản lý (kiểm kỹ ở 27-ma-duyet-giam-gia.mjs).
  ok('KT-08: thu ngân giảm quá 10% không kèm mã duyệt → 422', r.status === 422 && /10%/.test(r.body?.fields?.approvalCode ?? ''), r);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount: 1000, reason: '' });
  ok('KT-08: thiếu lý do → 422', r.status === 422 && r.body?.fields?.reason, r);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount: inv.subtotal + 1, reason: 'Giảm quá tạm tính' });
  ok('KT-08: giảm quá tạm tính → 422', r.status === 422 && r.body?.fields?.amount, r);
  const small = Math.floor(inv.subtotal / 10);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount: small, reason: 'Món ra chậm' });
  ok('KT-08: thu ngân giảm ≤ 10% được', r.status === 200 && r.body.discount === small && r.body.total === inv.subtotal - small && r.body.discountReason === 'Món ra chậm', r.body);
  ok('KT-08: ghi nhật ký giảm giá', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Giảm giá hóa đơn' AND ref_id=${inv.id}`)) === 1);
  r = await tnSelf.post(`/api/quan-ly/hoa-don/${inv.id}/giam-gia`, { amount: 0, reason: '' });
  ok('KT-08: thu ngân gọi API giảm giá của Quản lý → 403', r.status === 403, r.status);
  const big = Math.floor(inv.subtotal / 2);
  r = await ql.post(`/api/quan-ly/hoa-don/${inv.id}/giam-gia`, { amount: big, reason: 'Khách VIP của nhà hàng' });
  ok('KT-08: Quản lý giảm 50%', r.status === 200 && r.body.total === inv.subtotal - big, r.body);
  const total = r.body.total;

  // KT-09
  r = await cashier.get('/api/thu-ngan/cashiers');
  ok('KT-09: màn quầy chung → bắt buộc chọn thu ngân, có linh.tran', r.status === 200 && r.body.required === true && r.body.items.some((c) => c.id === LINH_ID), r.body);
  r = await tnSelf.get('/api/thu-ngan/cashiers');
  ok('KT-09: tài khoản riêng không vào được màn quầy', r.status === 403, r.status);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: total }] });
  ok('KT-09: thu tiền thiếu người thu → 422', r.status === 422 && r.body?.fields?.cashierId, r);
  const shared = sql("SELECT id FROM users WHERE username='khu.thu.ngan'");
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: shared, payments: [{ method: 'cash', amount: total }] });
  ok('KT-09: chọn tài khoản màn quầy chung làm người thu → 422', r.status === 422 && r.body?.fields?.cashierId, r);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: total, transactionRef: '  ' }] });
  ok('KT-12: chuyển khoản thiếu mã giao dịch → 422', r.status === 422 && r.body?.fields?.['payments.0.transactionRef'], r);
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: total }] });
  ok('KT-09: thu tiền ghi đúng người thu', r.status === 200 && sql(`SELECT GROUP_CONCAT(DISTINCT received_by) FROM payments WHERE invoice_id=${inv.id}`) === LINH_ID
    && sql(`SELECT cashier_id FROM invoices WHERE id=${inv.id}`) === LINH_ID, r);
  ok('KT-05: thu tiền xong → lịch đặt bàn "Hoàn tất"', sql(`SELECT status FROM reservations WHERE id=${resId}`) === 'completed');
  r = await cashier.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount: 0, reason: '' });
  ok('KT-08: hóa đơn đã thanh toán không giảm giá được → 409', r.status === 409, r);
  r = await ql.post(`/api/quan-ly/hoa-don/${inv.id}/huy`, { reason: 'Thử hủy để mở lại đơn' });
  ok('KT-05: Quản lý hủy hóa đơn → lịch quay về "Đã đến"', r.status === 200 && sql(`SELECT status FROM reservations WHERE id=${resId}`) === 'seated', r);
  r = await cashier.post(`/api/thu-ngan/orders/${C.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
  r = await cashier.post(`/api/thu-ngan/invoices/${r.body.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: r.body.total }] });
  ok('KT-05: thu lại → lịch "Hoàn tất"', r.status === 200 && sql(`SELECT status FROM reservations WHERE id=${resId}`) === 'completed', r);

  // KT-05: đóng bàn trống → lịch về "Đã xác nhận"; thu ngân tự đóng lịch kẹt "Đã đến".
  const t2 = freeTable();
  await cashier.post(`/api/thu-ngan/tables/${t2}/open`, {});
  const o2 = sql(`SELECT id FROM orders WHERE table_id=${t2} AND status='open'`);
  sql(`INSERT INTO reservations (code, customer_name, phone, guests, reserved_at, area_id, status, source)
       SELECT CONCAT('KT05B-', ${o2}), 'Khách KT05B', '0901234568', 2, NOW(), area_id, 'seated', 'phone' FROM dining_tables WHERE id=${t2};
       UPDATE orders SET reservation_id = LAST_INSERT_ID() WHERE id=${o2}; SELECT 1`);
  const res2 = sql(`SELECT reservation_id FROM orders WHERE id=${o2}`);
  r = await cashier.post(`/api/thu-ngan/orders/${o2}/close`, {});
  ok('KT-05: đóng bàn trống → lịch về "Đã xác nhận"', r.status === 200 && sql(`SELECT status FROM reservations WHERE id=${res2}`) === 'confirmed', r);
  sql(`UPDATE reservations SET status='seated' WHERE id=${res2}; SELECT 1`);
  r = await cashier.patch(`/api/thu-ngan/reservations/${res2}/status`, { status: 'completed' });
  ok('KT-05: thu ngân đóng tay lịch "Đã đến" → Hoàn tất', r.status === 200 && r.body.status === 'completed', r);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
