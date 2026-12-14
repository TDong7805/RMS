// [26-huy-mon-dang-lam.mjs] Hủy món bếp đang làm (V41, 14/12/2026).
//  - Bếp hủy được món Đang chế biến; thu ngân hủy được món Đang chế biến / Đã xong (chưa mang ra, đơn chưa lập hóa đơn).
//  - Món hủy kiểu này ghi cancel_stage và KHÔNG cộng lại kho (nguyên liệu đã dùng là hao hụt); hủy trước khi làm vẫn cộng lại.
//  - Khách vẫn chỉ hủy được món Chờ chế biến. Món đã mang ra không hủy được. Hủy cả đơn khi có món đã làm vẫn bị chặn.
//  - Bếp thấy món thu ngân hủy lúc đang làm (danh sách "changed"); Quản lý thấy "hủy sau khi làm" và giá vốn hao hụt.
// Tự tạo món + nguyên liệu riêng (hậu tố thời gian); tạm mở cửa cả ngày rồi trả lại giờ mở cửa cũ.
import { BASE, sql, fakeClockIn, openAllDay } from '../lib/env.mjs';
openAllDay('26');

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
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");
fakeClockIn(['cashier', 'kitchen']);
const kho = await login('thao.bui');
const ql = await login('tuan.nguyen');
const tn = await login('khu.thu.ngan');
const bep = await login('khu.bep');
const LINH_ID = sql("SELECT id FROM users WHERE username='linh.tran'");
const SUF = Date.now().toString().slice(-6);
const kitchenQty = async (id) => (await kho.get('/api/kho/ingredients/' + id)).body.kitchenQty;

/* ---------------- Chuẩn bị: nguyên liệu 10 kg giá 200.000 đ/kg, chuyển 5 kg vào bếp; món 0,5 kg / phần */
let r = await kho.post('/api/kho/ingredients', { name: 'Thịt test hủy món ' + SUF, group: 'meat', unit: 'kg', minLevel: 0, note: '', openingQty: 10, openingCost: 200000 });
const I = r.body;
await kho.post('/api/kho/issues', { reason: 'transfer', receiverId: '', note: '', lines: [{ ingredientId: I.id, qty: 5 }] });
const cat = (await ql.get('/api/dish-categories')).body.find((c) => c.name === 'Khai vị');
const dish = (await ql.post('/api/dishes', { name: 'Món test hủy đang làm ' + SUF, categoryId: cat.id, price: 90000, image: null, status: 'selling' })).body;
await bep.put(`/api/bep/recipes/${dish.id}`, { lines: [{ ingredientId: I.id, qty: 0.5 }] });
ok('chuẩn bị: bếp có 5 kg', near(await kitchenQty(I.id), 5));

const table = sql(`SELECT t.id FROM dining_tables t JOIN areas a ON a.id=t.area_id WHERE a.is_active=1 AND t.status='available'
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id=t.id AND o.status='open') ORDER BY t.id LIMIT 1`);
const token = sql(`SELECT qr_token FROM dining_tables WHERE id=${table}`);
await tn.post(`/api/thu-ngan/tables/${table}/open`, {});
// 6 lần gửi, mỗi lần 1 phần → 6 món riêng: A–F. Món xuống bếp ngay (tắt xác nhận) → trừ 3 kg lúc gửi.
const ids = [];
for (let k = 0; k < 6; k++) {
  r = await pub(token + '/orders', { items: [{ dishId: dish.id, qty: 1, note: 'món ' + 'ABCDEF'[k] }] });
  ids.push(r.body.items.find((i) => i.note === 'món ' + 'ABCDEF'[k]).id);
}
const [A, B, C, D, E, F] = ids;
const orderId = sql(`SELECT order_id FROM order_items WHERE id=${A}`);
ok('gửi 6 phần → bếp còn 2 kg', near(await kitchenQty(I.id), 2), await kitchenQty(I.id));
const restored = (id) => sql(`SELECT COUNT(*) FROM stock_transactions WHERE order_item_id=${id} AND move_type='sale_cancel'`);
const stage = (id) => sql(`SELECT CONCAT(status,'/',IFNULL(cancel_stage,'-')) FROM order_items WHERE id=${id}`);

/* ---------------- Bếp hủy món đang làm */
await bep.post('/api/bep/items/start', { ids: [A, B, C, E, F] });
r = await pub(`${token}/items/${A}/cancel`, {});
ok('khách vẫn không hủy được món đang làm → 409', r.status === 409, r);
r = await bep.post(`/api/bep/items/${A}/cancel`, { reason: 'made_wrong', note: '', markSoldOut: false });
ok('bếp hủy món đang làm (Làm hỏng / làm sai)', r.status === 200, r);
ok('món A: đã hủy, ghi "đang chế biến"', stage(A) === 'cancelled/cooking', stage(A));
ok('hủy sau khi làm → không cộng lại kho (bếp vẫn 2 kg)', near(await kitchenQty(I.id), 2) && restored(A) === '0', await kitchenQty(I.id));
ok('ghi nhật ký "Hủy món đang làm"', Number(sql(`SELECT COUNT(*) FROM audit_logs WHERE action='Hủy món đang làm' AND ref_id=${A}`)) === 1);
ok('thu ngân nhận thông báo bếp hủy món', Number(sql(`SELECT COUNT(*) FROM notifications WHERE title LIKE 'Bếp hủy món Món test hủy đang làm ${SUF}%'`)) >= 1);

/* ---------------- Món đã xong: bếp không hủy, thu ngân hủy được */
await bep.post('/api/bep/items/complete', { ids: [B] });
r = await bep.post(`/api/bep/items/${B}/cancel`, { reason: 'other', note: 'Thử hủy món đã xong', markSoldOut: false });
ok('bếp hủy món đã xong → 409, nhờ thu ngân', r.status === 409 && /thu ngân/.test(r.body?.message), r);
r = await tn.post(`/api/thu-ngan/items/${B}/cancel`, { reason: 'left', note: '' });
ok('thu ngân hủy món đã xong (chưa mang ra)', r.status === 200 && r.body.order.items.find((i) => i.id === B)?.cancelStage === 'done', r.body?.order?.items?.find((i) => i.id === B));
ok('món B không cộng lại kho', near(await kitchenQty(I.id), 2) && restored(B) === '0');

/* ---------------- Thu ngân hủy món bếp đang làm → bếp được báo dừng làm */
r = await tn.post(`/api/thu-ngan/items/${C}/cancel`, { reason: 'changed_mind', note: '' });
ok('thu ngân hủy món đang làm', r.status === 200 && stage(C) === 'cancelled/cooking', r);
const q = (await bep.get('/api/bep/queue')).body;
ok('màn bếp: món C nằm trong danh sách vừa hủy (đã bắt đầu làm)', q.changed.some((i) => i.id === C && i.startedAt), q.changed.map((i) => i.id));
ok('màn bếp: món C không còn trong món đang làm', !q.items.some((i) => i.id === C));
ok('món C không cộng lại kho', near(await kitchenQty(I.id), 2) && restored(C) === '0');

/* ---------------- Hủy trước khi làm vẫn như cũ */
r = await tn.post(`/api/thu-ngan/items/${D}/cancel`, { reason: 'wrong_order', note: '' });
ok('hủy món chờ chế biến → cộng lại 0,5 kg (bếp 2,5)', r.status === 200 && stage(D) === 'cancelled/-' && near(await kitchenQty(I.id), 2.5) && restored(D) === '1', await kitchenQty(I.id));

/* ---------------- Món đã mang ra, hủy cả đơn, hóa đơn */
await bep.post('/api/bep/items/complete', { ids: [E, F] });
await bep.post('/api/bep/items/serve', { ids: [E] });
r = await tn.post(`/api/thu-ngan/items/${E}/cancel`, { reason: 'left', note: '' });
ok('món đã mang ra → 409', r.status === 409 && /mang ra/.test(r.body?.message), r);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/cancel`, { reason: 'left', note: '' });
ok('hủy cả đơn khi có món đã làm vẫn bị chặn', r.status === 409 && /không thể hủy cả đơn/.test(r.body?.message), r);
r = await tn.post(`/api/thu-ngan/orders/${orderId}/invoice`, { vatCompany: '', vatTaxCode: '' });
const inv = r.body;
ok('hóa đơn chỉ tính 2 món còn lại (E, F)', r.status === 200 && inv.total === 2 * 90000, inv?.total);
r = await tn.post(`/api/thu-ngan/items/${F}/cancel`, { reason: 'left', note: '' });
ok('đơn đã lập hóa đơn → không hủy món được', r.status === 409, r);

/* ---------------- Quản lý: món hủy sau khi làm, hao hụt */
const rep = (await ql.get('/api/quan-ly/mon-huy')).body;
const row = (id) => rep.items.find((x) => x.id === id);
ok('báo cáo: A, C ghi "cooking", B ghi "done", D không', row(A)?.stage === 'cooking' && row(C)?.stage === 'cooking' && row(B)?.stage === 'done' && row(D)?.stage === null, [row(A), row(B), row(C), row(D)].map((x) => x?.stage));
ok('báo cáo: hao hụt mỗi món = 0,5 kg × 200.000 = 100.000 đ; hủy trước khi làm = 0', row(A)?.wasteCost === 100000 && row(B)?.wasteCost === 100000 && row(D)?.wasteCost === 0, [row(A)?.wasteCost, row(D)?.wasteCost]);
ok('báo cáo: tổng hủy sau khi làm ≥ 3 món, hao hụt ≥ 300.000 đ', rep.afterStartCount >= 3 && rep.afterStartAmount >= 270000 && rep.wasteCost >= 300000, { n: rep.afterStartCount, w: rep.wasteCost });

/* ---------------- Dọn: thu tiền cho bàn trống lại */
r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { cashierId: LINH_ID, payments: [{ method: 'transfer', amount: inv.total, transactionRef: 'FT26' }] });
ok('thu tiền, bàn trống lại', r.status === 200 && sql(`SELECT status FROM dining_tables WHERE id=${table}`) === 'available', r);

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
