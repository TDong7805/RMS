// [22-ban-mon-tru-kho.mjs] Bán món tự trừ kho, cách B (V35, 10/12/2026): 2 nơi giữ hàng Kho chính / Bếp & quầy.
//  - Phiếu chuyển vào bếp / bếp trả về kho (tổng không đổi), phiếu hủy theo nơi, hủy phiếu chuyển.
//  - Thực đơn QR tự hiện "Hết" khi bếp không đủ làm 1 phần; gọi quá → "Chỉ còn n phần …" (máy chủ chặn).
//  - Món chờ xác nhận giữ chỗ (chưa trừ); phục vụ xác nhận → trừ kho; món xuống bếp ngay → trừ lúc gửi.
//  - Hủy món (khách / thu ngân / bếp) → cộng lại Bếp & quầy. Món chưa có công thức không giới hạn.
//  - Báo "sắp hết tại bếp" theo tối thiểu tại bếp; kiểm kê theo từng nơi.
// Tự tạo món + nguyên liệu riêng (hậu tố thời gian); tạm mở cửa cả ngày rồi trả lại giờ mở cửa cũ.
import { BASE, sql, fakeClockIn, fakeClockOut } from '../lib/env.mjs';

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
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

fakeClockIn(['cashier', 'kitchen', 'waiter']);
sql(`DROP TABLE IF EXISTS _oh_22; CREATE TABLE _oh_22 AS SELECT * FROM opening_hours;
     UPDATE opening_hours SET is_open = 1, open_time = '00:00:00', close_time = '23:59:59'; SELECT 1`);
sql("UPDATE system_settings SET setting_value='true' WHERE setting_key='order.require_confirm'; SELECT 1");

const kho = await login('thao.bui');
const ql = await login('tuan.nguyen');
const tn = await login('khu.thu.ngan');
const bep = await login('khu.bep');
const pv = await login('nam.hoang');
const SUF = Date.now().toString().slice(-6);
const ing = async (id) => (await kho.get('/api/kho/ingredients/' + id)).body;

try {
/* ---------------- Dữ liệu mẫu V35_1: có phiếu chuyển đầu ca, bếp có hàng */
ok('dữ liệu mẫu: có phiếu chuyển vào bếp', Number(sql("SELECT COUNT(*) FROM stock_issues WHERE reason = 'transfer'")) >= 1);
ok('dữ liệu mẫu: tổng tồn = Kho chính + Bếp & quầy, không âm nơi nào',
  sql('SELECT COUNT(*) FROM ingredients WHERE kitchen_qty < 0 OR kitchen_qty > stock_qty') === '0');

/* ---------------- Chuẩn bị: nguyên liệu 10 kg (toàn bộ ở Kho chính), món có công thức 0,5 kg / phần */
let r = await kho.post('/api/kho/ingredients', { name: 'Thịt test bán món ' + SUF, group: 'meat', unit: 'kg', minLevel: 1, kitchenMin: 1.5, note: '', openingQty: 10, openingCost: 200000 });
const I = r.body;
ok('nguyên liệu mới: tồn 10, tại bếp 0, tối thiểu tại bếp 1,5', r.status === 200 && I.onHand === 10 && I.kitchenQty === 0 && I.kitchenMin === 1.5, r.body);
r = await kho.post('/api/kho/ingredients', { name: 'Thịt test sai tối thiểu ' + SUF, group: 'meat', unit: 'kg', minLevel: 1, kitchenMin: -1, note: '', openingQty: 0 });
ok('tối thiểu tại bếp âm → 422 tại ô', r.status === 422 && r.body.fields?.kitchenMin, r.body);
const cat = (await ql.get('/api/dish-categories')).body.find((c) => c.name === 'Khai vị');
const dish = (await ql.post('/api/dishes', { name: 'Món test trừ kho ' + SUF, categoryId: cat.id, price: 90000, image: null, status: 'selling' })).body;
const plain = (await ql.post('/api/dishes', { name: 'Món test không công thức ' + SUF, categoryId: cat.id, price: 30000, image: null, status: 'selling' })).body;
r = await bep.put(`/api/bep/recipes/${dish.id}`, { lines: [{ ingredientId: I.id, qty: 0.5 }] });
ok('bếp lưu công thức 0,5 kg / phần', r.status === 200 && r.body.lines.length === 1, r.body);

const table = sql("SELECT id FROM dining_tables WHERE status='available' AND id NOT IN (SELECT table_id FROM reservations WHERE table_id IS NOT NULL AND status IN ('pending','confirmed') AND reserved_at BETWEEN NOW() - INTERVAL 3 HOUR AND NOW() + INTERVAL 3 HOUR) ORDER BY id DESC LIMIT 1");
const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${table}`);
const menuDish = async (id) => (await pub(token + '/menu')).body.dishes.find((d) => d.id === id);

ok('bếp chưa có hàng → thực đơn tự hiện Hết', (await menuDish(dish.id))?.soldOut === true, await menuDish(dish.id));
ok('món chưa có công thức vẫn bán (không giới hạn)', (await menuDish(plain.id))?.soldOut === false);

/* ---------------- Phiếu chuyển vào bếp */
r = await kho.post('/api/kho/issues', { reason: 'kitchen', receiverId: '', note: '', lines: [{ ingredientId: I.id, qty: 1 }] });
ok('lý do "xuất cho bếp" cũ không lập mới được → 422', r.status === 422 && r.body.fields?.reason, r.body);
r = await kho.post('/api/kho/issues', { reason: 'transfer', receiverId: '', note: '', lines: [{ ingredientId: I.id, qty: 11 }] });
ok('chuyển quá tồn Kho chính → 422 "Kho chính chỉ còn"', r.status === 422 && /Kho chính chỉ còn 10/.test(r.body.fields?.['lines.0.qty'] ?? ''), r.body);
r = await kho.post('/api/kho/issues', { reason: 'transfer', receiverId: '', note: 'đầu ca', lines: [{ ingredientId: I.id, qty: 3 }] });
const tr1 = r.body;
ok('chuyển 3 kg vào bếp (không cần ghi chú)', r.status === 200 && tr1.reason === 'transfer' && tr1.location === null, r.body);
let g = await ing(I.id);
ok('sau chuyển: tổng vẫn 10, tại bếp 3', g.onHand === 10 && g.kitchenQty === 3, { on: g.onHand, k: g.kitchenQty });
ok('thực đơn mở lại món khi bếp có hàng', (await menuDish(dish.id))?.soldOut === false);

/* ---------------- Gọi món: chặn quá số còn, giữ chỗ khi chờ xác nhận */
const opened = await tn.post(`/api/thu-ngan/tables/${table}/open`, { guests: 2 });
ok('mở bàn', opened.status === 200, opened.body);
const orderId = opened.body?.order?.id;
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 7 }, { dishId: plain.id, qty: 20 }] });
ok('gọi 7 phần khi bếp đủ 6 → 422 "Chỉ còn 6 phần" tại dòng món', r.status === 422 && /Chỉ còn 6 phần/.test(r.body.message) && r.body.fields?.['items.0.qty'] && !r.body.fields?.['items.1.qty'], r.body);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 4 }] });
ok('khách gửi 4 phần → chờ xác nhận', r.status === 200 && r.body.unconfirmedCount === 1, r.body);
const item4 = r.body.items.find((i) => i.dishId === dish.id && i.status === 'unconfirmed')?.id;
g = await ing(I.id);
ok('món chờ xác nhận chưa trừ kho (tại bếp vẫn 3)', g.kitchenQty === 3, g.kitchenQty);
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 3 }] });
ok('giữ chỗ: còn 2 phần (6 − 4 đang chờ) → gọi 3 bị chặn', r.status === 422 && /Chỉ còn 2 phần/.test(r.body.message), r.body);

/* ---------------- Phục vụ xác nhận → trừ kho, ghi sổ "bán món" */
sql(`UPDATE order_items SET created_at = NOW() - INTERVAL 10 MINUTE WHERE order_id = ${orderId} AND status = 'unconfirmed'; SELECT 1`);
r = await pv.post(`/api/phuc-vu/orders/${orderId}/confirm`, {});
ok('phục vụ xác nhận đơn', r.status === 200 && r.body.unconfirmedCount === 0, r.body);
g = await ing(I.id);
ok('xác nhận → trừ 2 kg ở bếp và tổng (tại bếp 1, tổng 8)', near(g.kitchenQty, 1) && near(g.onHand, 8), { k: g.kitchenQty, on: g.onHand });
ok('sổ kho ghi dòng "sale" gắn món', sql(`SELECT COUNT(*) FROM stock_transactions WHERE order_item_id = ${item4} AND move_type = 'sale' AND kitchen_change = -2`) === '1');
r = await kho.get(`/api/kho/ingredients/${I.id}/moves?type=out`);
const mv = (r.body.items ?? r.body).find((m) => m.type === 'sale');
ok('thẻ kho lọc Xuất có dòng bán món, kèm thay đổi tại bếp', mv && near(mv.qtyChange, -2) && near(mv.kitchenChange, -2) && near(mv.kitchenAfter, 1), mv);
const noti = (await kho.get('/api/notifications')).body.items.find((n) => n.title.includes('Thịt test bán món ' + SUF) && /tại bếp/.test(n.title));
ok('xuống tới tối thiểu tại bếp → thông báo "sắp hết tại bếp" tới Kho', noti && /sắp hết tại bếp/.test(noti.title), noti);
const notiBep = (await bep.get('/api/notifications')).body.items.find((n) => n.title.includes('Thịt test bán món ' + SUF));
ok('thông báo sắp hết tại bếp tới Bếp (chỉ để xem)', notiBep && notiBep.href == null, notiBep);
r = await bep.get('/api/bep/stock-check');
ok('bếp: kiểm tra nguyên liệu tính theo tồn tại bếp (còn 2 phần)', r.body.dishes.find((d) => d.id === dish.id)?.portions === 2, r.body.dishes.find((d) => d.id === dish.id));

/* ---------------- Hủy món đã trừ → cộng lại bếp */
r = await tn.post(`/api/thu-ngan/items/${item4}/cancel`, { reason: 'wrong_order', note: '' });
ok('thu ngân hủy món chờ chế biến', r.status === 200, r.body);
g = await ing(I.id);
ok('hủy món → cộng lại 2 kg (tại bếp 3, tổng 10)', near(g.kitchenQty, 3) && near(g.onHand, 10), { k: g.kitchenQty, on: g.onHand });
ok('sổ kho ghi "sale_cancel" +2', sql(`SELECT COUNT(*) FROM stock_transactions WHERE order_item_id = ${item4} AND move_type = 'sale_cancel' AND kitchen_change = 2`) === '1');

/* ---------------- Tắt bước xác nhận: món xuống bếp ngay → trừ lúc gửi; bếp hủy → cộng lại */
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 2 }] });
const item2 = r.body?.items?.find((i) => i.dishId === dish.id && i.status === 'pending')?.id;
g = await ing(I.id);
ok('món xuống bếp ngay → trừ lúc gửi (tại bếp 2)', r.status === 200 && item2 && near(g.kitchenQty, 2), { st: r.status, k: g.kitchenQty });
r = await bep.post(`/api/bep/items/${item2}/cancel`, { reason: 'other', note: 'Thử hủy', markSoldOut: false });
g = await ing(I.id);
ok('bếp hủy món chờ chế biến → cộng lại (tại bếp 3)', r.status === 200 && near(g.kitchenQty, 3), { st: r.status, k: g.kitchenQty });
r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1 }] });
const item1 = r.body?.items?.find((i) => i.dishId === dish.id && i.status === 'pending' && i.qty === 1)?.id;
r = await pub(`${token}/items/${item1}/cancel`, {});
g = await ing(I.id);
ok('khách tự hủy món → cộng lại (tại bếp 3)', r.status === 200 && near(g.kitchenQty, 3), { st: r.status, k: g.kitchenQty });

/* ---------------- Bếp trả về kho, hủy hàng theo nơi, hủy phiếu chuyển */
r = await kho.post('/api/kho/issues', { reason: 'return', receiverId: '', note: '', lines: [{ ingredientId: I.id, qty: 4 }] });
ok('trả về kho quá tồn tại bếp → 422 "Bếp & quầy chỉ còn 3"', r.status === 422 && /Bếp & quầy chỉ còn 3/.test(r.body.fields?.['lines.0.qty'] ?? ''), r.body);
r = await kho.post('/api/kho/issues', { reason: 'return', receiverId: '', note: '', lines: [{ ingredientId: I.id, qty: 1 }] });
const ret = r.body;
g = await ing(I.id);
ok('bếp trả 1 kg về kho: tổng 10, tại bếp 2', r.status === 200 && near(g.onHand, 10) && near(g.kitchenQty, 2), { on: g.onHand, k: g.kitchenQty });
r = await kho.post('/api/kho/issues', { reason: 'damaged', receiverId: '', note: 'rơi vỡ', lines: [{ ingredientId: I.id, qty: 0.5 }] });
ok('phiếu hủy chưa chọn nơi → 422 tại ô nơi', r.status === 422 && r.body.fields?.location, r.body);
r = await kho.post('/api/kho/issues', { reason: 'damaged', location: 'kitchen', receiverId: '', note: 'rơi vỡ ở bếp', lines: [{ ingredientId: I.id, qty: 0.5 }] });
const dmg = r.body;
g = await ing(I.id);
ok('hủy hư hỏng ở bếp: tổng 9,5, tại bếp 1,5', r.status === 200 && dmg.location === 'kitchen' && near(g.onHand, 9.5) && near(g.kitchenQty, 1.5), { on: g.onHand, k: g.kitchenQty });
r = await kho.post('/api/kho/issues', { reason: 'expired', location: 'main', receiverId: '', note: 'quá hạn', lines: [{ ingredientId: I.id, qty: 1 }] });
g = await ing(I.id);
ok('hủy hết hạn ở Kho chính: tổng 8,5, tại bếp giữ 1,5', r.status === 200 && near(g.onHand, 8.5) && near(g.kitchenQty, 1.5), { on: g.onHand, k: g.kitchenQty });
r = await kho.get('/api/kho/issues/' + tr1.id);
ok('hủy phiếu chuyển 3 kg khi bếp còn 1,5 → không hủy được (có lý do)', r.body.canCancel === false && /Bếp & quầy chỉ còn 1,5/.test(r.body.cannotCancelReason ?? ''), r.body.cannotCancelReason);
r = await kho.patch(`/api/kho/issues/${ret.id}/cancel`, { reason: 'Trả nhầm về kho' });
g = await ing(I.id);
ok('hủy phiếu bếp trả về → hàng quay lại bếp (tại bếp 2,5, tổng 8,5)', r.status === 200 && near(g.kitchenQty, 2.5) && near(g.onHand, 8.5), { st: r.status, k: g.kitchenQty });
r = await kho.patch(`/api/kho/issues/${dmg.id}/cancel`, { reason: 'Ghi nhầm hàng hỏng' });
g = await ing(I.id);
ok('hủy phiếu hủy hàng ở bếp → trả lại bếp (tại bếp 3, tổng 9)', r.status === 200 && near(g.kitchenQty, 3) && near(g.onHand, 9), { st: r.status, k: g.kitchenQty, on: g.onHand });

/* ---------------- Kiểm kê theo từng nơi */
r = await kho.post('/api/kho/stocktakes', { location: 'kitchen', scope: 'pick', groups: [], ingredientIds: [I.id], note: 'kiểm bếp' });
const stk = r.body;
ok('lập phiếu kiểm kê Bếp & quầy: tồn sổ sách = tồn tại bếp 3', r.status === 200 && stk.location === 'kitchen' && stk.lines[0].onHand === 3, r.body);
r = await kho.post('/api/kho/stocktakes', { location: 'main', scope: 'pick', groups: [], ingredientIds: [I.id], note: 'kiểm kho' });
ok('cùng nguyên liệu vẫn kiểm kê được ở Kho chính (khóa theo từng nơi): tồn 6', r.status === 200 && r.body.lines[0].onHand === 6, r.body);
const stkMain = r.body;
const line = stk.lines[0].id;
await kho.put(`/api/kho/stocktakes/${stk.id}/lines/${line}`, { actualQty: 2.6, reason: 'natural', note: '', estUnitCost: null });
r = await kho.post(`/api/kho/stocktakes/${stk.id}/submit`);
ok('gửi duyệt kiểm kê bếp (lệch −0,4)', r.status === 200 && r.body.status === 'pending', r.body);
r = await ql.patch(`/api/stocktake-approvals/${stk.id}/approve`);
g = await ing(I.id);
ok('duyệt → chỉ trừ ở bếp: tại bếp 2,6, tổng 8,6 (Kho chính giữ 6)', r.status === 200 && near(g.kitchenQty, 2.6) && near(g.onHand, 8.6), { st: r.status, k: g.kitchenQty, on: g.onHand });
await kho.del(`/api/kho/stocktakes/${stkMain.id}`);
r = await kho.post('/api/kho/stocktakes', { location: 'xa', scope: 'all', groups: [], ingredientIds: [], note: '' });
ok('nơi kiểm kê sai → 422', r.status === 422 && r.body.fields?.location, r.body);

/* ---------------- Dọn: hủy đơn thử, bỏ công thức */
if (orderId) await tn.post(`/api/thu-ngan/orders/${orderId}/cancel`, { reason: 'other', note: 'Dọn dữ liệu kiểm thử' });
await bep.put(`/api/bep/recipes/${dish.id}`, { lines: [] });
await ql.del(`/api/dishes/${plain.id}`); // món đã có trong đơn thì giữ lại (bộ này chạy cuối nên không làm lệch số món bộ khác)
} finally {
  sql(`DELETE FROM opening_hours; INSERT INTO opening_hours SELECT * FROM _oh_22; DROP TABLE _oh_22;
       UPDATE system_settings SET setting_value='true' WHERE setting_key='order.require_confirm'; SELECT 1`);
  fakeClockOut();
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
