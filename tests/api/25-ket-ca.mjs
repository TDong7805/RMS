// [25-ket-ca.mjs] Kết ca, kiểm két (V40, 14/12/2026).
//  Quầy có một két tiền mặt, mỗi lúc tối đa một ca két mở. Tiền mặt thu trong ca tự gắn vào ca; kết ca đếm tiền,
//  hệ thống so với tiền phải có (đầu ca + tiền mặt đã thu, bỏ hóa đơn Quản lý đã hủy), lệch thì bắt buộc lý do và báo Quản lý.
//  Số liệu chụp lại lúc kết ca. Bộ tự kết hết ca mình mở, không để ca nào mở khi xong.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('25');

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
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'");
const LINH = sql("SELECT full_name FROM users WHERE username='linh.tran'");
const CS = '/api/thu-ngan/cash-sessions';

const freeTable = () => sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = (id) => sql(`SELECT qr_token FROM dining_tables WHERE id=${id}`);

/** Mở bàn, gọi 1 món qua QR, bếp làm xong, lập hóa đơn. Trả hóa đơn. */
async function invoice() {
  const table = freeTable();
  await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
  const dish = (await pub(token(table) + '/menu')).body.dishes.find((d) => !d.soldOut && !d.groupId);
  await pub(token(table) + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
  const orderId = sql(`SELECT id FROM orders WHERE table_id=${table} AND status='open'`);
  const itemId = sql(`SELECT id FROM order_items WHERE order_id=${orderId} LIMIT 1`);
  await bep.post('/api/bep/items/complete', { ids: [itemId] });
  return (await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
}
const payCash = (inv, amount = inv.total) => tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'cash', amount }] });
const sessionOf = (inv) => sql(`SELECT IFNULL(cash_session_id,'') FROM payments WHERE invoice_id=${inv.id} AND method='cash'`);

// Bộ chạy trên CSDL test mới: không có ca két nào. Nếu còn ca mở từ lần chạy hỏng trước thì dừng cho rõ.
let r = await tn.get(CS + '/current');
ok('chưa có ca két đang mở', r.status === 200 && r.body.session === null, r.body);
if (r.body?.session) process.exit(1);

/* ---------------- Thu tiền mặt lúc chưa mở ca */
const inv0 = await invoice();
r = await payCash(inv0);
ok('thu tiền mặt lúc chưa mở ca vẫn được', r.status === 200 && r.body.status === 'paid', r);
ok('khoản thu đó không thuộc ca nào', sessionOf(inv0) === '', sessionOf(inv0));
r = await tn.get(CS + '/current');
ok('màn kết ca báo tiền mặt thu ngoài ca hôm nay', r.body.outsideToday >= inv0.total, r.body);

/* ---------------- Mở ca */
r = await tn.post(CS, { openingCash: 500000, note: '' });
ok('máy quầy chung: thiếu người mở ca → 422 cashierId', r.status === 422 && r.body.fields?.cashierId, r);
r = await tn.post(CS, { openingCash: -1, cashierId: LINH_ID });
ok('tiền đầu ca âm → 422', r.status === 422 && r.body.fields?.openingCash, r);
r = await tn.post(CS, { cashierId: LINH_ID });
ok('thiếu tiền đầu ca → 422', r.status === 422 && r.body.fields?.openingCash, r);
r = await tn.post(CS, { openingCash: 2_000_000_000, cashierId: LINH_ID });
ok('tiền đầu ca quá lớn → 422', r.status === 422 && r.body.fields?.openingCash, r);
r = await ql.post(CS, { openingCash: 0 });
ok('Quản lý không mở ca két được (chỉ xem) → 403', r.status === 403, r.status);
r = await tn.post(CS, { openingCash: 500000, note: 'Ca sáng', cashierId: LINH_ID });
const s1 = r.body;
ok('mở ca: mã KC…, đang mở, ghi người mở', r.status === 200 && /^KC\d{4}-\d{3}$/.test(s1.code) && s1.status === 'open' && s1.openedBy === LINH
  && s1.openingCash === 500000 && s1.cashSales === 0 && s1.expectedCash === 500000, r);
r = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID });
ok('mở ca thứ hai khi ca trước chưa kết → 409', r.status === 409 && /chưa kết/.test(r.body?.message), r);
ok('ghi nhật ký mở ca', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Mở ca két' AND ref_id=${s1.id}`)) === 1);

/* ---------------- Thu tiền trong ca */
const invA = await invoice();
r = await payCash(invA);
ok('thu tiền mặt trong ca → gắn vào ca', r.status === 200 && sessionOf(invA) === s1.id, sessionOf(invA));
const invB = await invoice();
r = await tn.post(`/api/thu-ngan/invoices/${invB.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: invB.total, transactionRef: 'FT25' }] });
ok('chuyển khoản không tính vào két', r.status === 200 && sql(`SELECT IFNULL(cash_session_id,'') FROM payments WHERE invoice_id=${invB.id}`) === '', r);
const invC = await invoice();
const part = Math.min(50000, invC.total - 1000);
r = await tn.post(`/api/thu-ngan/invoices/${invC.id}/pay`, { cashierId: LINH_ID, payments: [
  { method: 'cash', amount: part, cashGiven: part + 20000 },
  { method: 'transfer', amount: invC.total - part, transactionRef: 'FT25C' },
] });
ok('thu 2 hình thức: chỉ phần tiền mặt vào ca', r.status === 200 && sessionOf(invC) === s1.id, r);
const invD = await invoice();
await payCash(invD);

let cur = (await tn.get(CS + '/current')).body.session;
let sales = invA.total + part + invD.total;
ok('tiền mặt đã thu = đúng các phần tiền mặt (không tính tiền thối)', cur.cashSales === sales && cur.paymentCount === 3, cur);
ok('tiền phải có = đầu ca + đã thu', cur.expectedCash === 500000 + sales, cur);

/* ---------------- Quản lý hủy hóa đơn đã thu tiền mặt → coi như trả lại tiền khách */
r = await ql.post(`/api/quan-ly/hoa-don/${invA.id}/huy`, { reason: 'Thu nhầm bàn, trả lại tiền' });
ok('Quản lý hủy hóa đơn A đã thu tiền mặt', r.status === 200, r);
cur = (await tn.get(CS + '/current')).body.session;
sales -= invA.total;
ok('hóa đơn bị hủy không còn tính vào tiền phải có', cur.cashSales === sales && cur.expectedCash === 500000 + sales, cur);
r = await tn.get(`${CS}/${s1.id}`);
ok('chi tiết ca: 3 lần thu tiền mặt, hóa đơn A ghi Đã hủy', r.status === 200 && r.body.payments.length === 3
  && r.body.payments.find((p) => p.invoiceId === invA.id)?.invoiceStatus === 'cancelled' && r.body.payments.every((p) => p.receivedBy === LINH), r.body);
// Đơn A mở lại sau khi hủy: thu lại bằng chuyển khoản cho gọn.
const invA2 = (await tn.post(`/api/thu-ngan/orders/${invA.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
await tn.post(`/api/thu-ngan/invoices/${invA2.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: invA2.total, transactionRef: 'FT25A' }] });

/* ---------------- Kết ca: lệch */
const expected1 = 500000 + sales;
r = await tn.post(`${CS}/${s1.id}/close`, { cashierId: LINH_ID });
ok('kết ca thiếu số đếm được → 422', r.status === 422 && r.body.fields?.countedCash, r);
r = await tn.post(`${CS}/${s1.id}/close`, { countedCash: expected1 - 10000, cashierId: LINH_ID, note: '' });
ok('két thiếu mà không ghi lý do → 422, báo số thiếu', r.status === 422 && /thiếu 10\.000/.test(r.body.fields?.note ?? ''), r);
r = await tn.post(`${CS}/${s1.id}/close`, { countedCash: expected1 - 10000, cashierId: LINH_ID, note: 'Thối nhầm cho khách' });
ok('kết ca: lệch −10.000, chốt số', r.status === 200 && r.body.status === 'closed' && r.body.difference === -10000 && r.body.countedCash === expected1 - 10000
  && r.body.expectedCash === expected1 && r.body.closedBy === LINH && r.body.closeNote === 'Thối nhầm cho khách', r);
ok('báo Quản lý khi két lệch', Number(sql(`SELECT COUNT(*) FROM notifications n JOIN notification_recipients nr ON nr.notification_id=n.id
  JOIN users u ON u.id=nr.user_id WHERE n.type_code='cash_session' AND n.ref_id=${s1.id} AND u.username='tuan.nguyen'`)) === 1);
const note = (await ql.get('/api/notifications')).body?.items?.find((n) => n.title.includes(s1.code));
ok('thông báo mở tab Kết ca của Quản lý', note?.href === `/quan-ly/so-lieu?tab=cash&id=${s1.id}`, note);
ok('ghi nhật ký kết ca', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Kết ca két' AND ref_id=${s1.id}`)) === 1);
r = await tn.post(`${CS}/${s1.id}/close`, { countedCash: expected1, cashierId: LINH_ID });
ok('kết lại ca đã kết → 409', r.status === 409, r);

/* ---------------- Số đã chốt không đổi về sau */
r = await ql.post(`/api/quan-ly/hoa-don/${invD.id}/huy`, { reason: 'Hủy sau khi kết ca để thử' });
ok('Quản lý hủy hóa đơn D (thu trong ca đã kết)', r.status === 200, r);
r = await tn.get(`${CS}/${s1.id}`);
ok('ca đã kết giữ nguyên số đã chốt', r.body.session.expectedCash === expected1 && r.body.session.cashSales === sales, r.body.session);
ok('chi tiết: hóa đơn A (hủy trước kết ca) không tính, D (hủy sau) vẫn tính', r.body.payments.find((p) => p.invoiceId === invA.id)?.counted === false
  && r.body.payments.find((p) => p.invoiceId === invD.id)?.counted === true, r.body.payments);
const invD2 = (await tn.post(`/api/thu-ngan/orders/${invD.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
await tn.post(`/api/thu-ngan/invoices/${invD2.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: invD2.total, transactionRef: 'FT25D' }] });

/* ---------------- Sau khi kết ca */
r = await tn.get(CS + '/current');
ok('hết ca: chưa có ca mở, gợi ý tiền đầu ca = số đếm lần trước', r.body.session === null && r.body.lastCounted === expected1 - 10000, r.body);
const invE = await invoice();
await payCash(invE);
ok('thu tiền mặt sau khi kết ca → không thuộc ca nào', sessionOf(invE) === '', sessionOf(invE));

/* ---------------- Ca thứ hai: khớp */
r = await tn.post(CS, { openingCash: 0, cashierId: LINH_ID });
const s2 = r.body;
ok('mở ca thứ hai, mã tăng dần', r.status === 200 && s2.code !== s1.code, r);
const notesBefore = sql("SELECT COUNT(*) FROM notifications WHERE type_code='cash_session'");
r = await tn.post(`${CS}/${s2.id}/close`, { countedCash: 0, cashierId: LINH_ID });
ok('kết ca khớp không cần ghi chú', r.status === 200 && r.body.difference === 0, r);
ok('kết ca khớp không báo Quản lý', sql("SELECT COUNT(*) FROM notifications WHERE type_code='cash_session'") === notesBefore);

/* ---------------- Danh sách, quyền xem */
r = await ql.get(CS);
ok('Quản lý xem danh sách ca két hôm nay', r.status === 200 && r.body.items.some((s) => s.id === s1.id) && r.body.items.some((s) => s.id === s2.id)
  && r.body.totalShort >= 10000 && r.body.outsideCash >= inv0.total + invE.total, r.body);
r = await ql.get(`${CS}/${s1.id}`);
ok('Quản lý xem chi tiết ca két', r.status === 200 && r.body.session.code === s1.code, r.status);
r = await ql.post(`${CS}/${s2.id}/close`, { countedCash: 0 });
ok('Quản lý không kết ca được (chỉ xem) → 403', r.status === 403, r.status);
r = await waiter.get(CS);
ok('Phục vụ không xem được ca két → 403', r.status === 403, r.status);
r = await tn.get(`${CS}?from=2026-01-01&to=2026-12-31`);
ok('khoảng ngày quá 62 ngày → 422', r.status === 422, r);
r = await tn.get(`${CS}/999999`);
ok('ca két không tồn tại → 404', r.status === 404, r);
ok('không còn ca két nào mở', sql("SELECT COUNT(*) FROM cash_sessions WHERE status='open'") === '0');

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
