// [29-chong-gui-mon-trung.mjs] Chống gửi món trùng (V45, 21/12/2026).
//  - Mỗi lần gửi giỏ kèm submitId. Gửi lại cùng mã (mạng chập chờn, khách bấm "Gửi lại") → 200, trả đơn hiện tại, KHÔNG thêm món.
//  - Gửi đồng thời nhiều yêu cầu cùng mã → chỉ ghi một lượt món.
//  - Mã khác (khách cố ý gọi thêm cùng món) hoặc không có mã (bản cũ) → thêm món như thường.
//  - Mã sai dạng → 422 tại ô submitId.
//  - Gửi lại cùng mã sau khi món cuối cùng đã hết vẫn trả 200 (lần đầu đã ghi), không báo "món đã hết".
// Tắt bước xác nhận món (món xuống bếp ngay — trường hợp món trùng gây hại nhất), mở cửa cả ngày, dọn bằng hủy đơn.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('29');

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH') };
}
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);

const oldConfirm = sql("SELECT IFNULL((SELECT setting_value FROM system_settings WHERE setting_key='order.require_confirm'), 'true')");
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
process.on('exit', () => sql(`UPDATE system_settings SET setting_value='${oldConfirm}' WHERE setting_key='order.require_confirm'; SELECT 1`));
fakeClockIn(['cashier', 'kitchen']);
const tn = await login('khu.thu.ngan');
const ql = await login('tuan.nguyen');
const SUF = Date.now().toString().slice(-6);

const table = sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = sql(`SELECT qr_token FROM dining_tables WHERE id=${table}`);
let r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
ok('chuẩn bị: thu ngân mở bàn', r.status === 200, r);
const dish = (await pub(token + '/menu')).body.dishes.find((d) => !d.soldOut);
const line = [{ dishId: dish.id, qty: 2, note: 'chống trùng' }];
const orderId = () => sql(`SELECT id FROM orders WHERE table_id=${table} AND status='open'`);
const itemCount = () => Number(sql(`SELECT COUNT(*) FROM order_items WHERE order_id=${orderId()}`));
const batches = () => Number(sql(`SELECT COUNT(DISTINCT batch_no) FROM order_items WHERE order_id=${orderId()}`));

/* ---------------- Gửi lại cùng mã */
const A = `test-${SUF}-aaaaaaaa`;
r = await pub(token + '/orders', { items: line, submitId: A });
ok('gửi giỏ lần đầu (có submitId) → 200', r.status === 200 && r.body.items.length === 1, r);
const after1 = itemCount();
r = await pub(token + '/orders', { items: line, submitId: A });
ok('gửi lại cùng mã → 200, trả đơn hiện tại', r.status === 200 && r.body.items.length === after1, r);
ok('gửi lại cùng mã → không thêm món, vẫn 1 lượt', itemCount() === after1 && batches() === 1, { n: itemCount(), b: batches() });
ok('ghi một dòng order_submits cho mã A', sql(`SELECT COUNT(*) FROM order_submits WHERE order_id=${orderId()} AND submit_key='${A}'`) === '1');

/* ---------------- Gửi đồng thời cùng mã */
const B = `test-${SUF}-bbbbbbbb`;
const rs = await Promise.all(Array.from({ length: 5 }, () => pub(token + '/orders', { items: line, submitId: B })));
ok('5 yêu cầu đồng thời cùng mã → đều 200', rs.every((x) => x.status === 200), rs.map((x) => x.status));
ok('5 yêu cầu đồng thời cùng mã → chỉ thêm 1 lượt món', batches() === 2 && itemCount() === after1 * 2, { n: itemCount(), b: batches() });

/* ---------------- Mã khác / không có mã: gọi thêm như thường */
r = await pub(token + '/orders', { items: line, submitId: `test-${SUF}-cccccccc` });
ok('cùng món nhưng mã khác (khách cố ý gọi thêm) → thêm lượt mới', r.status === 200 && batches() === 3, { b: batches() });
r = await pub(token + '/orders', { items: line });
ok('không kèm submitId (bản cũ) → vẫn gửi được, thêm lượt mới', r.status === 200 && batches() === 4, { b: batches() });

/* ---------------- Mã sai dạng */
r = await pub(token + '/orders', { items: line, submitId: 'mã sai!' });
ok('submitId sai dạng → 422 tại ô submitId', r.status === 422 && r.body?.fields?.submitId, r);
r = await pub(token + '/orders', { items: line, submitId: 'x'.repeat(65) });
ok('submitId dài quá 64 ký tự → 422', r.status === 422 && r.body?.fields?.submitId, r);
ok('gửi sai dạng không thêm món', batches() === 4);

/* ---------------- Gửi lại sau khi món đã hết: lần đầu đã ghi nên vẫn trả 200 */
const D = `test-${SUF}-dddddddd`;
const dish2 = (await ql.post('/api/dishes', { name: 'Món test chống trùng ' + SUF, categoryId: dish.categoryId, price: 50000, image: null, status: 'selling' })).body;
r = await pub(token + '/orders', { items: [{ dishId: dish2.id, qty: 1 }], submitId: D });
ok('gửi món mới (mã D) → 200', r.status === 200, r);
r = await ql.patch(`/api/dishes/${dish2.id}/status`, { status: 'stopped' });
const stopped = sql(`SELECT status FROM dishes WHERE id=${dish2.id}`) !== 'selling';
r = await pub(token + '/orders', { items: [{ dishId: dish2.id, qty: 1 }], submitId: D });
ok('món đã ngừng bán, gửi lại cùng mã D → vẫn 200, không thêm món', stopped && r.status === 200 && batches() === 5, { stopped, status: r.status, b: batches() });

/* ---------------- Đơn mới của bàn: mã cũ không còn tác dụng (mã theo từng đơn) */
const oldOrder = orderId();
r = await tn.post(`/api/thu-ngan/orders/${oldOrder}/cancel`, { reason: 'left', note: 'Dọn kiểm thử chống trùng' });
ok('dọn: hủy đơn', r.status === 200, r);
r = await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
r = await pub(token + '/orders', { items: line, submitId: A });
ok('lượt khách mới, dùng lại mã A → ghi món bình thường (mã gắn theo đơn)', r.status === 200 && orderId() !== oldOrder && itemCount() === after1, { n: itemCount() });
r = await tn.post(`/api/thu-ngan/orders/${orderId()}/cancel`, { reason: 'left', note: 'Dọn kiểm thử chống trùng' });
ok('dọn: hủy đơn thứ hai, bàn trống lại', r.status === 200 && sql(`SELECT status FROM dining_tables WHERE id=${table}`) === 'available', r);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
