// [27-ma-duyet-giam-gia.mjs] Duyệt giảm giá lớn bằng mã của Quản lý (V42, 14/12/2026).
//  Thu ngân tự giảm tới invoice.cashier_max_discount_percent (mặc định 10%). Giảm hơn: Quản lý nhập mã duyệt 6 số tại quầy.
//  Mã đặt ở Cấu hình hệ thống → Thanh toán (cần mật khẩu đăng nhập), chỉ lưu bản băm; sai 5 lần thì chặn 10 phút.
//  Seed dev: tuan.nguyen có mã 246810. Bộ trả lại đúng mã đó và mức 10% khi xong.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('27');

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
const QL_ID = sql("SELECT id FROM users WHERE username='tuan.nguyen'");
const QL_NAME = sql("SELECT full_name FROM users WHERE username='tuan.nguyen'");
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'");
const SEED_CODE = '246810';
const POLICY = '/api/settings/discount';
const auditCount = (where) => Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE ${where}`));
const PCT_LOG = "action='Cập nhật mức giảm giá của thu ngân' AND detail='10% → 0%'";
const CODE_LOG = `action IN ('Đổi mã duyệt giảm giá','Xóa mã duyệt giảm giá') AND ref_id=${QL_ID}`;
const pctLog0 = auditCount(PCT_LOG), codeLog0 = auditCount(CODE_LOG);
const TN2 = 'khu.thu.ngan.t' + (Date.now() % 100000); // mỗi lần chạy một tài khoản quầy tạm, xong thì xóa mềm

const freeTable = () => sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = (id) => sql(`SELECT qr_token FROM dining_tables WHERE id=${id}`);

/** Mở bàn, gọi 2 phần một món qua QR, bếp làm xong, lập hóa đơn. Trả hóa đơn. */
async function invoice() {
  const table = freeTable();
  await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
  const dish = (await pub(token(table) + '/menu')).body.dishes.find((d) => !d.soldOut && !d.groupId);
  await pub(token(table) + '/orders', { items: [{ dishId: dish.id, qty: 2 }] });
  const orderId = sql(`SELECT id FROM orders WHERE table_id=${table} AND status='open'`);
  const itemId = sql(`SELECT id FROM order_items WHERE order_id=${orderId} LIMIT 1`);
  await bep.post('/api/bep/items/complete', { ids: [itemId] });
  return (await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
}
const disc = (who, inv, amount, approvalCode, reason = 'Khách quen lâu năm') =>
  who.post(`/api/thu-ngan/invoices/${inv.id}/discount`, { amount, reason, approvalCode });

/* ---------------- Cấu hình */
let r = await ql.get(POLICY);
ok('Quản lý xem cấu hình: mặc định 10%, seed đã có mã', r.status === 200 && r.body.cashierMaxPercent === 10 && r.body.myCodeSet === true && r.body.managersWithCode >= 1, r.body);
r = await tn.get(POLICY);
ok('thu ngân không xem cấu hình giảm giá → 403', r.status === 403, r.status);
r = await waiter.put(POLICY, { cashierMaxPercent: 50 });
ok('phục vụ không sửa được → 403', r.status === 403, r.status);
r = await ql.put(POLICY, { cashierMaxPercent: 150 });
ok('mức % ngoài 0–100 → 422', r.status === 422 && r.body?.fields?.cashierMaxPercent, r);

/* ---------------- Thu ngân giảm trong / quá mức */
const A = await invoice();
const max = Math.floor((A.subtotal * 10) / 100);
ok('hóa đơn trả mức thu ngân tự giảm', A.cashierMaxPercent === 10 && A.cashierMaxDiscount === max && A.discountApprovedBy === null, A);
r = await disc(tn, A, max);
ok('giảm đúng bằng mức cho phép không cần mã', r.status === 200 && r.body.discount === max && r.body.discountApprovedBy === null, r);
const over = max + 1000;
r = await disc(tn, A, over);
ok('giảm quá mức, không kèm mã → 422 ở ô mã duyệt', r.status === 422 && /10%/.test(r.body?.fields?.approvalCode ?? ''), r);
r = await disc(tn, A, over, '111222');
ok('mã sai → 422, báo còn 4 lần', r.status === 422 && /còn 4 lần/.test(r.body?.fields?.approvalCode ?? ''), r);
ok('mã sai không đổi số giảm', Number(sql(`SELECT discount_amount FROM invoices WHERE id=${A.id}`)) === max);
r = await disc(tn, A, over, SEED_CODE);
ok('mã đúng → giảm được, ghi tên Quản lý duyệt', r.status === 200 && r.body.discount === over && r.body.total === A.subtotal - over && r.body.discountApprovedBy === QL_NAME, r.body);
ok('CSDL: discount_approved_by = Quản lý', sql(`SELECT discount_approved_by FROM invoices WHERE id=${A.id}`) === QL_ID);
ok('nhật ký ghi "duyệt bằng mã"', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Giảm giá hóa đơn' AND ref_id=${A.id} AND detail LIKE '%duyệt bằng mã%'`)) === 1);
ok('lý do giảm vẫn đọc đúng', r.body.discountReason === 'Khách quen lâu năm', r.body.discountReason);
ok('Quản lý duyệt nhận thông báo', Number(sql(`SELECT COUNT(*) FROM notifications n JOIN notification_recipients nr ON nr.notification_id=n.id
  WHERE n.type_code='discount_approval' AND n.ref_table='invoices' AND n.ref_id=${A.id} AND nr.user_id=${QL_ID}`)) === 1);
r = await ql.get('/api/notifications');
const note = (r.body?.items ?? []).find((n) => /duyệt giảm giá/.test(n.title ?? ''));
ok('thông báo mở trang Hóa đơn của Quản lý', note?.href === '/quan-ly/so-lieu?tab=invoices', note ?? r.body);
r = await disc(tn, A, max - 1000);
ok('giảm lại trong mức → bỏ người duyệt', r.status === 200 && r.body.discountApprovedBy === null && sql(`SELECT IFNULL(discount_approved_by,'')FROM invoices WHERE id=${A.id}`) === '', r.body);
r = await ql.post(`/api/quan-ly/hoa-don/${A.id}/giam-gia`, { amount: Math.floor(A.subtotal / 2), reason: 'Khách VIP của nhà hàng' });
ok('Quản lý tự giảm ở Xem số liệu → ghi chính Quản lý là người duyệt', r.status === 200 && sql(`SELECT discount_approved_by FROM invoices WHERE id=${A.id}`) === QL_ID, r);
r = await disc(tn, A, 0, undefined, '');
ok('bỏ giảm giá → không còn người duyệt', r.status === 200 && r.body.discount === 0 && r.body.discountApprovedBy === null, r.body);

/* ---------------- Sai quá 5 lần: dùng một tài khoản quầy chung tạm (chép từ khu.thu.ngan) để không chặn máy quầy chính.
   Tài khoản riêng (linh.tran) không vào được API máy quầy. */
sql(`INSERT INTO users (username, password_hash, must_change_password, full_name, email, role_id, status, shared_screen)
     SELECT '${TN2}', password_hash, 0, 'Máy quầy thử khóa', '${TN2}@kiem-thu.local', role_id, 'active', 1 FROM users WHERE username='khu.thu.ngan'; SELECT 1`);
const tn2 = await login(TN2);
for (let i = 1; i <= 4; i++) await disc(tn2, A, over, '999888');
r = await disc(tn2, A, over, '999888');
ok('sai lần thứ 5 → báo đã tạm chặn', r.status === 422 && /tạm chặn/.test(r.body?.fields?.approvalCode ?? ''), r);
r = await disc(tn2, A, over, SEED_CODE);
ok('đang bị chặn thì mã đúng cũng → 429', r.status === 429 && /quá nhiều lần/.test(r.body?.message ?? ''), r);
r = await disc(tn, A, over, SEED_CODE);
ok('máy quầy khác (tài khoản khác) không bị chặn theo', r.status === 200 && r.body.discount === over, r);
sql(`UPDATE users SET deleted_at=NOW() WHERE username='${TN2}'; SELECT 1`);

/* ---------------- BUG-004: gửi đồng thời nhiều mã sai — chỉ tối đa 5 lần được so (một tài khoản quầy tạm khác) */
const TN3 = TN2 + 'b';
sql(`INSERT INTO users (username, password_hash, must_change_password, full_name, email, role_id, status, shared_screen)
     SELECT '${TN3}', password_hash, 0, 'Máy quầy thử đồng thời', '${TN3}@kiem-thu.local', role_id, 'active', 1 FROM users WHERE username='khu.thu.ngan'; SELECT 1`);
const tn3 = await login(TN3);
const burst = await Promise.all(Array.from({ length: 20 }, (_, i) => disc(tn3, A, over, String(300001 + i * 13))));
const checked = burst.filter((x) => x.status === 422).length, limited = burst.filter((x) => x.status === 429).length;
ok('BUG-004: 20 mã duyệt sai gửi đồng thời → tối đa 5 lần được kiểm, còn lại 429', checked <= 5 && checked + limited === 20, { checked, limited });
sql(`UPDATE users SET deleted_at=NOW() WHERE username='${TN3}'; SELECT 1`);

/* ---------------- Mức 0%: mọi lần giảm đều cần mã */
r = await ql.put(POLICY, { cashierMaxPercent: 0 });
ok('đặt mức 0%', r.status === 200 && r.body.cashierMaxPercent === 0, r.body);
ok('nhật ký ghi đổi mức', auditCount(PCT_LOG) === pctLog0 + 1);
r = await disc(tn, A, 1000);
ok('mức 0%: giảm 1.000 đ cũng cần mã', r.status === 422 && r.body?.fields?.approvalCode, r);
r = await ql.put(POLICY, { cashierMaxPercent: 10 });
ok('trả lại mức 10%', r.status === 200 && r.body.cashierMaxPercent === 10, r.body);

/* ---------------- Đặt / đổi / xóa mã của mình */
const MY = POLICY + '/my-code';
r = await ql.put(MY, { currentPassword: 'SaiMatKhau1', code: '135792', confirmCode: '135792' });
ok('đổi mã: sai mật khẩu → 422', r.status === 422 && r.body?.fields?.currentPassword, r);
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: '123456', confirmCode: '123456' });
ok('mã liên tiếp 123456 → 422 (dễ đoán)', r.status === 422 && /dễ đoán/.test(r.body?.fields?.code ?? ''), r);
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: '777777', confirmCode: '777777' });
ok('mã lặp 777777 → 422', r.status === 422 && r.body?.fields?.code, r);
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: '12a45', confirmCode: '12a45' });
ok('mã không đủ 6 số → 422', r.status === 422 && /6 chữ số/.test(r.body?.fields?.code ?? ''), r);
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: '135792', confirmCode: '135790' });
ok('nhập lại không khớp → 422', r.status === 422 && r.body?.fields?.confirmCode, r);
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: '135792', confirmCode: '135792' });
ok('đổi mã thành công', r.status === 200 && r.body.myCodeSet === true && r.body.myCodeSetAt, r.body);
ok('CSDL chỉ lưu bản băm', /^\$2[aby]\$/.test(sql(`SELECT approval_code_hash FROM users WHERE id=${QL_ID}`)));
r = await disc(tn, A, over + 1000, SEED_CODE);
ok('mã cũ hết hiệu lực', r.status === 422 && r.body?.fields?.approvalCode, r);
r = await disc(tn, A, over + 1000, '135792');
ok('mã mới dùng được', r.status === 200 && r.body.discountApprovedBy === QL_NAME, r);

/* ---------------- BUG-017: đặt mã không còn báo "trùng mã Quản lý khác" (lộ mã người khác); trùng thì lúc duyệt báo 409 */
const QL2 = 'ql.thu.trung.' + (Date.now() % 100000);
sql(`INSERT INTO users (username, password_hash, must_change_password, full_name, email, role_id, status)
     SELECT '${QL2}', password_hash, 0, 'Quản lý thử trùng mã', '${QL2}@kiem-thu.local', role_id, 'active' FROM users WHERE username='tuan.nguyen'; SELECT 1`);
const ql2 = await login(QL2);
r = await ql2.put(MY, { currentPassword: 'Rms@2026', code: '135792', confirmCode: '135792' });
ok('BUG-017: Quản lý khác đặt đúng mã đang dùng → vẫn lưu, không lộ là mã của người khác', r.status === 200 && r.body.myCodeSet === true, r);
r = await disc(tn, A, over + 1500, '135792');
ok('BUG-017: mã trùng của 2 Quản lý → 409 nhờ đổi mã, không giảm', r.status === 409 && /trùng với mã của nhiều Quản lý/.test(r.body?.message ?? ''), r);
sql(`UPDATE users SET approval_code_hash=NULL, deleted_at=NOW() WHERE username='${QL2}'; SELECT 1`);
r = await ql.post(MY + '/remove', { currentPassword: '' });
ok('xóa mã thiếu mật khẩu → 422', r.status === 422 && r.body?.fields?.currentPassword, r);
r = await ql.post(MY + '/remove', { currentPassword: 'Rms@2026' });
ok('xóa mã', r.status === 200 && r.body.myCodeSet === false && r.body.managersWithCode === 0, r.body);
r = await disc(tn, A, over + 2000, '135792');
ok('không Quản lý nào có mã → 409 hướng dẫn', r.status === 409 && /Chưa Quản lý nào đặt mã/.test(r.body?.message ?? ''), r);
ok('nhật ký đổi / xóa mã', auditCount(CODE_LOG) === codeLog0 + 2);

/* ---------------- Trả lại như seed, dọn hóa đơn */
r = await ql.put(MY, { currentPassword: 'Rms@2026', code: SEED_CODE, confirmCode: SEED_CODE });
ok('đặt lại mã seed', r.status === 200 && r.body.myCodeSet === true, r.body);
// BUG-003: Quản lý giảm 100% (mời khách) → hóa đơn 0 đ hoàn tất được mà không cần khoản thu.
r = await ql.post(`/api/quan-ly/hoa-don/${A.id}/giam-gia`, { amount: A.subtotal, reason: 'Mời khách VIP của quán' });
ok('BUG-003: Quản lý giảm 100% → tổng 0 đ', r.status === 200 && Number(sql(`SELECT total_amount FROM invoices WHERE id=${A.id}`)) === 0, r);
r = await tn.post(`/api/thu-ngan/invoices/${A.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount: 0 }] });
ok('BUG-003: hóa đơn 0 đ mà gửi khoản thu 0 đ → 422 (không ghi khoản thu rỗng)', r.status === 422, r);
r = await tn.post(`/api/thu-ngan/invoices/${A.id}/pay`, { cashierId: LINH_ID, payments: [] });
ok('BUG-003: hóa đơn 0 đ hoàn tất không cần khoản thu → đã thanh toán, đơn đóng, bàn trống', r.status === 200 && r.body.status === 'paid'
  && sql(`SELECT COUNT(*) FROM payments WHERE invoice_id=${A.id}`) === '0'
  && sql(`SELECT o.status FROM orders o JOIN invoices i ON i.order_id=o.id WHERE i.id=${A.id}`) === 'completed', r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
