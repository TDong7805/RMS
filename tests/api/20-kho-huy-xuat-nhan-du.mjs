// [20-kho-huy-xuat-nhan-du.mjs] Lỗi nội bộ #10 và #9 (06/12/2026).
//  #10: nhận hàng theo phiếu mua với ĐƠN GIÁ THỰC TẾ khác giá phiếu mua và nhận DƯ số đặt (bắt buộc ghi chú, tối đa gấp đôi);
//       giá vốn + công nợ tính theo số thực nhận; hủy phiếu nhập trả công nợ đúng.
//  #9:  hủy phiếu xuất (không xóa): trả tồn, tính lại giá vốn, ghi ai / lúc nào / vì sao; thủ kho chỉ hủy phiếu mình lập trong
//       hạn giờ, Quản lý hủy được sau đó; chặn khi đang kiểm kê hoặc đã kiểm kê sau phiếu (chốt kỳ).
// Tự tạo nguyên liệu + nhà cung cấp riêng (hậu tố thời gian) — chạy lại được.
import { BASE, sql } from '../lib/env.mjs';

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH'), del: call('DELETE') };
}
const kho = await login('thao.bui');
const ql = await login('tuan.nguyen');
const tn = await login('linh.tran');
const SUF = Date.now().toString().slice(-6);
const ing = async (id) => (await kho.get('/api/kho/ingredients/' + id)).body;
const near = (a, b, eps = 0.011) => Math.abs(a - b) < eps;
const today = new Date().toISOString().slice(0, 10);

/* ---------------- Chuẩn bị: nguyên liệu 20 kg giá vốn 100.000, nhà cung cấp, phiếu mua 10 kg × 100.000 */
let r = await kho.post('/api/kho/ingredients', { name: 'Thăn ngoại test #9-10 ' + SUF, group: 'meat', unit: 'kg', minLevel: 1, note: '', openingQty: 20, openingCost: 100000 });
const I = r.body;
ok('chuẩn bị nguyên liệu 20 kg × 100.000', r.status === 200 && I.onHand === 20, r);
r = await kho.post('/api/kho/suppliers', { name: 'NCC thử #9-10 ' + SUF, phone: '0909123456', paymentMethod: 'transfer', contact: 'Chị Test', links: [{ ingredientId: I.id, purchaseUnit: 'kg', factor: 1, price: 100000, minOrder: 1 }] });
const sup = r.body;
ok('chuẩn bị nhà cung cấp', r.status === 200, r);
const po0 = { supplierId: sup.id, name: 'Thăn ngoại test ' + SUF, orderDate: today, expectedDate: today, note: '', discountPercent: null, discount: 0, taxPercent: 0, otherCost: 0, lines: [{ ingredientId: I.id, qty: 10, unitPrice: 100000 }] };
r = await kho.post('/api/kho/purchase-orders?action=order', po0);
const po = r.body;
ok('chuẩn bị phiếu mua 10 kg × 100.000 (đã đặt)', r.status === 200 && po.status === 'ordered' && po.total === 1000000, r);
let pod = (await kho.get('/api/kho/purchase-orders/' + po.id)).body;
const lineId = pod.lines[0].id;
const recv = (lines, note = '') => kho.post(`/api/kho/purchase-orders/${po.id}/receipts`, { note, lines });

/* ---------------- #10: giá thực tế khác phiếu mua */
r = await recv([{ purchaseOrderItemId: lineId, qty: 4, unitPrice: 120000, note: '' }]);
ok('#10 giá khác phiếu mua, không ghi chú → 422 ở ghi chú dòng', r.status === 422 && r.body.fields?.['lines.0.note'], r);
r = await recv([{ purchaseOrderItemId: lineId, qty: 1, unitPrice: 0, note: 'giá 0' }]);
ok('#10 đơn giá 0 → 422', r.status === 422 && r.body.fields?.['lines.0.unitPrice'], r);
r = await recv([{ purchaseOrderItemId: lineId, qty: 4, unitPrice: 120000, note: 'Hóa đơn NCC tăng giá' }]);
ok('#10 nhận 4 kg giá thực tế 120.000 (có ghi chú)', r.status === 200 && r.body.lines[0].unitPrice === 120000 && r.body.value === 480000, r.body);
let i1 = await ing(I.id);
ok('#10 giá vốn bình quân theo giá thực tế: (20×100.000 + 4×120.000) / 24', near(i1.avgCost, Math.round((2000000 + 480000) / 24 * 100) / 100), i1.avgCost);
pod = (await kho.get('/api/kho/purchase-orders/' + po.id)).body;
ok('#10 công nợ phải trả theo giá thực tế = 480.000', Math.round(pod.payable) === 480000 && Math.round(pod.debt) === 480000, { payable: pod.payable, debt: pod.debt });

/* ---------------- #10: nhận dư số đặt */
r = await recv([{ purchaseOrderItemId: lineId, qty: 9, note: '' }]);
ok('#10 nhận dư (còn 6, nhận 9) không ghi chú → 422', r.status === 422 && r.body.fields?.['lines.0.note'], r);
r = await recv([{ purchaseOrderItemId: lineId, qty: 17, note: 'giao dư' }]);
ok('#10 nhận quá gấp đôi số đặt (4 + 17 > 20) → 422', r.status === 422 && r.body.fields?.['lines.0.qty'], r);
r = await recv([{ purchaseOrderItemId: lineId, qty: 9, note: 'NCC giao dư 3 kg, đã đồng ý nhận' }]);
const overReceipt = r.body;
ok('#10 nhận dư 9 kg có ghi chú (giá phiếu mua)', r.status === 200 && r.body.lines[0].unitPrice === 100000, r);
pod = (await kho.get('/api/kho/purchase-orders/' + po.id)).body;
ok('#10 phiếu mua: đã nhận 13/10 → Đã nhận đủ', pod.receiveStatus === 'received' && pod.lines[0].qtyReceived === 13, { st: pod.receiveStatus, q: pod.lines[0].qtyReceived });
ok('#10 công nợ = 480.000 + 9 × 100.000 = 1.380.000', Math.round(pod.payable) === 1380000, pod.payable);
ok('#10 tồn = 20 + 4 + 9 = 33', near((await ing(I.id)).onHand, 33, 1e-6));

/* Hủy phiếu nhận dư → công nợ, số đã nhận trở lại */
r = await kho.patch(`/api/kho/receipts/${overReceipt.id}/cancel`, { reason: 'Nhập nhầm, trả lại NCC' });
ok('#10 hủy phiếu nhận dư', r.status === 200 && r.body.status === 'cancelled', r);
pod = (await kho.get('/api/kho/purchase-orders/' + po.id)).body;
ok('#10 sau hủy: đã nhận 4, Nhận một phần, công nợ 480.000', pod.lines[0].qtyReceived === 4 && pod.receiveStatus === 'partial' && Math.round(pod.payable) === 480000, { q: pod.lines[0].qtyReceived, st: pod.receiveStatus, p: pod.payable });
i1 = await ing(I.id);
ok('#10 sau hủy: tồn 24', near(i1.onHand, 24, 1e-6), i1.onHand);

/* ---------------- #9: hủy phiếu xuất — người lập, trong hạn */
const emp = (await kho.get('/api/kho/employees')).body;
const hung = emp.find((e) => /Hùng/.test(e.fullName));
const avgBefore = i1.avgCost;
r = await kho.post('/api/kho/issues', { reason: 'damaged', location: 'main', receiverId: hung?.id ?? '', note: 'ca trưa', lines: [{ ingredientId: I.id, qty: 5 }] });
const is1 = r.body;
ok('#9 xuất 5 kg cho bếp', r.status === 200 && is1.status === 'posted' && is1.canCancel === true, r.body);
ok('#9 tồn còn 19', near((await ing(I.id)).onHand, 19, 1e-6));
r = await kho.patch(`/api/kho/issues/${is1.id}/cancel`, { reason: 'abc' });
ok('#9 lý do < 5 ký tự → 422', r.status === 422 && r.body.fields?.reason, r);
r = await tn.patch(`/api/kho/issues/${is1.id}/cancel`, { reason: 'Thu ngân thử hủy' });
ok('#9 thu ngân không hủy được → 403', r.status === 403, r.status);
r = await kho.patch(`/api/kho/issues/${is1.id}/cancel`, { reason: 'Xuất nhầm, bếp trả lại' });
ok('#9 người lập hủy phiếu xuất → Đã hủy, ghi người + lý do + lúc hủy',
  r.status === 200 && r.body.status === 'cancelled' && r.body.cancelReason === 'Xuất nhầm, bếp trả lại' && r.body.cancelledBy && r.body.cancelledAt, r.body);
i1 = await ing(I.id);
ok('#9 tồn trả lại 24', near(i1.onHand, 24, 1e-6), i1.onHand);
ok('#9 giá vốn giữ nguyên khi không có nhập xen giữa', near(i1.avgCost, avgBefore), { before: avgBefore, after: i1.avgCost });
ok('#9 phiếu vẫn còn (không xóa)', sql(`SELECT COUNT(*) FROM stock_issues WHERE id = ${is1.id} AND status = 'cancelled'`) === '1');
r = await kho.patch(`/api/kho/issues/${is1.id}/cancel`, { reason: 'Hủy lần hai' });
ok('#9 hủy lần hai → bị chặn', r.status >= 400 && r.status < 500 && r.status !== 422, r);
r = await kho.get(`/api/kho/ingredients/${I.id}/moves?type=adjust`);
const moves = r.body.items ?? r.body;
ok('#9 thẻ kho có dòng "issue_cancel" +5 (lọc Điều chỉnh)', moves.some((m) => m.type === 'issue_cancel' && near(m.qtyChange, 5, 1e-6)), moves.slice(0, 3));
r = await kho.get(`/api/kho/issues?keyword=${encodeURIComponent(is1.code)}`);
ok('#9 lịch sử: phiếu hiện "Đã hủy", tổng giá trị không tính phiếu hủy', r.status === 200 && r.body.items[0]?.status === 'cancelled' && r.body.totalValue === 0, r.body);

/* Giá vốn tính lại khi có nhập xen giữa: xuất 4 kg, nhập 6 kg giá 150.000, rồi hủy phiếu xuất */
i1 = await ing(I.id);
r = await kho.post('/api/kho/issues', { reason: 'other', location: 'main', receiverId: '', note: 'thử giá vốn', lines: [{ ingredientId: I.id, qty: 4 }] });
const is2 = r.body;
const cost2 = is2.lines[0].unitCost;
await kho.post('/api/kho/receipts/direct', { supplierId: null, sourceName: 'Chợ', note: '', lines: [{ ingredientId: I.id, unit: 'kg', qty: 6, unitPrice: 150000 }] });
const mid = await ing(I.id);
r = await kho.patch(`/api/kho/issues/${is2.id}/cancel`, { reason: 'Xuất nhầm phiếu' });
const after2 = await ing(I.id);
const expect = Math.round((mid.onHand * mid.avgCost + 4 * cost2) / (mid.onHand + 4) * 100) / 100;
ok('#9 hủy sau khi có nhập xen giữa: giá vốn tính lại bình quân gia quyền', r.status === 200 && near(after2.avgCost, expect, 0.02) && near(after2.onHand, mid.onHand + 4, 1e-6), { mid, after: after2.avgCost, expect });

/* ---------------- #9: quyền — không phải người lập / quá hạn giờ */
r = await kho.post('/api/kho/issues', { reason: 'damaged', location: 'main', receiverId: '', note: 'thử', lines: [{ ingredientId: I.id, qty: 1 }] });
const is3 = r.body;
sql(`UPDATE stock_issues SET created_by = (SELECT id FROM users WHERE username = 'tuan.nguyen') WHERE id = ${is3.id}`);
r = await kho.get('/api/kho/issues/' + is3.id);
ok('#9 phiếu người khác lập: thủ kho không hủy được (có lý do)', r.body.canCancel === false && /người lập/.test(r.body.cannotCancelReason ?? ''), r.body.cannotCancelReason);
r = await kho.patch(`/api/kho/issues/${is3.id}/cancel`, { reason: 'Không phải phiếu của tôi' });
ok('#9 thủ kho hủy phiếu người khác → bị chặn', r.status >= 400 && r.status !== 422, r.status);

r = await kho.post('/api/kho/issues', { reason: 'damaged', location: 'main', receiverId: '', note: 'thử', lines: [{ ingredientId: I.id, qty: 1 }] });
const is4 = r.body;
sql(`UPDATE stock_issues SET created_at = DATE_SUB(created_at, INTERVAL 2 DAY) WHERE id = ${is4.id}`);
r = await kho.get('/api/kho/issues/' + is4.id);
ok('#9 quá 24 giờ: thủ kho không hủy được', r.body.canCancel === false && /24 giờ/.test(r.body.cannotCancelReason ?? ''), r.body.cannotCancelReason);
r = await ql.get('/api/kho/issues/' + is4.id);
ok('#9 Quản lý xem phiếu xuất, hủy được', r.status === 200 && r.body.canCancel === true, r.body);
r = await ql.get('/api/kho/issues');
ok('#9 Quản lý xem danh sách phiếu xuất', r.status === 200 && Array.isArray(r.body.items), r.status);
r = await ql.post('/api/kho/issues', { reason: 'damaged', location: 'main', receiverId: '', note: 'thử', lines: [{ ingredientId: I.id, qty: 1 }] });
ok('#9 Quản lý KHÔNG lập phiếu xuất được → 403', r.status === 403, r.status);
r = await ql.patch(`/api/kho/issues/${is4.id}/cancel`, { reason: 'Quản lý hủy phiếu quá hạn' });
ok('#9 Quản lý hủy phiếu quá hạn', r.status === 200 && r.body.status === 'cancelled' && r.body.cancelledBy, r.body);
const auditN = sql(`SELECT COUNT(*) FROM audit_logs WHERE action = 'Hủy phiếu xuất' AND ref_id = ${is4.id}`);
ok('#9 nhật ký ghi "Hủy phiếu xuất"', auditN === '1', auditN);

/* ---------------- #9: chặn khi đang kiểm kê / đã chốt kỳ */
r = await kho.post('/api/kho/stocktakes', { scope: 'pick', groups: [], ingredientIds: [I.id], note: 'kiểm thử #9' });
const st = r.body;
ok('#9 tạo phiếu kiểm kê nháp chứa nguyên liệu', r.status === 200 && st.lines?.length === 1, r);
r = await ql.patch(`/api/kho/issues/${is3.id}/cancel`, { reason: 'Đang kiểm kê thử hủy' });
ok('#9 đang có phiếu kiểm kê chưa duyệt → không hủy được', r.status >= 400 && /kiểm kê chưa duyệt/.test(r.body?.message ?? ''), r.body);
const line = st.lines[0];
await kho.put(`/api/kho/stocktakes/${st.id}/lines/${line.id}`, { actualQty: line.bookQty ?? line.onHand, reason: null, note: '', estUnitCost: null });
r = await kho.post(`/api/kho/stocktakes/${st.id}/submit`, {});
ok('#9 kiểm kê khớp sổ sách → hoàn tất', r.status === 200 && r.body.status === 'matched', r.body?.status);
r = await ql.patch(`/api/kho/issues/${is3.id}/cancel`, { reason: 'Đã kiểm kê thử hủy' });
ok('#9 đã kiểm kê sau phiếu (chốt kỳ) → không hủy được', r.status >= 400 && /chốt kỳ/.test(r.body?.message ?? ''), r.body);

/* ---------------- Dashboard: phiếu đã hủy không tính vào giá trị xuất */
r = await kho.get('/api/kho/dashboard');
ok('dashboard kho vẫn chạy', r.status === 200, r.status);
r = await kho.get(`/api/kho/stock-summary?from=${today}&to=${today}&keyword=${encodeURIComponent(I.name)}`);
if (r.status === 200) {
  const row = (r.body.items ?? [])[0];
  ok('#9 nhập – xuất – tồn: tồn cuối khớp tồn hiện tại', row && near(row.closing, (await ing(I.id)).onHand, 1e-6), row);
}

console.log(`\n${pass} PASS, ${fail} FAIL`);
