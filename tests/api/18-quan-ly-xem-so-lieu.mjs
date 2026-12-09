// [18-quan-ly-xem-so-lieu.mjs] #13 (Đợt 3, 04/12/2026): Quản lý CHỈ XEM hóa đơn, đơn / món hủy, chấm công, bảng lương,
// tồn kho, phiếu mua — GET được, thêm / sửa / xóa thì 403. Món hủy: GET /api/quan-ly/mon-huy (chỉ Quản lý).
// #38: danh sách nguyên liệu sắp xếp theo cột (?sort=name / -onHand …). Chỉ đọc dữ liệu — chạy lại được.
import { BASE } from '../lib/env.mjs';

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 300)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), del: call('DELETE') };
}
const ql = await login('tuan.nguyen');
const tn = await login('khu.thu.ngan');
const kho = await login('thao.bui');

const today = new Date().toISOString().slice(0, 10);
const weekAgo = new Date(Date.now() - 6 * 86_400_000).toISOString().slice(0, 10);

/* ---------------- Quản lý xem được */
let r = await ql.get(`/api/thu-ngan/invoices?from=${weekAgo}&to=${today}`);
ok('quản lý xem danh sách hóa đơn', r.status === 200 && Array.isArray(r.body.items), r.status);
const inv = r.body.items?.[0];
if (inv) {
  r = await ql.get(`/api/thu-ngan/invoices/${inv.id}`);
  ok('quản lý xem chi tiết hóa đơn', r.status === 200 && r.body.code === inv.code, r.status);
}
r = await ql.get(`/api/thu-ngan/orders?from=${weekAgo}&to=${today}`);
ok('quản lý xem danh sách đơn', r.status === 200 && Array.isArray(r.body.items), r.status);
r = await ql.get(`/api/thu-ngan/attendance?from=${weekAgo}&to=${today}`);
ok('quản lý xem chấm công', r.status === 200 && Array.isArray(r.body.items), r.status);
r = await ql.get('/api/thu-ngan/payroll');
ok('quản lý xem danh sách kỳ lương', r.status === 200 && r.body.length >= 1, r.status);
const period = r.body?.[0];
if (period) {
  r = await ql.get(`/api/thu-ngan/payroll/${period.id}`);
  ok('quản lý xem bảng lương một kỳ', r.status === 200 && Array.isArray(r.body.lines), r.status);
}
r = await ql.get('/api/kho/ingredients?status=active');
ok('quản lý xem tồn kho', r.status === 200 && r.body.items.length > 0, r.status);
r = await ql.get('/api/kho/purchase-orders');
ok('quản lý xem phiếu mua', r.status === 200 && Array.isArray(r.body.items), r.status);
// 09/12/2026: dòng tổng trang Xem số liệu → Phiếu mua: totalValue / totalDebt cộng MỌI trang, bỏ phiếu nháp và đã hủy.
{
  const first = r.body;
  const all = [...first.items];
  for (let p = 2; p <= first.pageCount; p++) all.push(...(await ql.get(`/api/kho/purchase-orders?page=${p}`)).body.items);
  const counted = all.filter((x) => x.status !== 'draft' && x.status !== 'cancelled');
  const sum = (k) => Math.round(counted.reduce((s, x) => s + x[k], 0));
  ok('phiếu mua: có tổng tiền và còn nợ', typeof first.totalValue === 'number' && typeof first.totalDebt === 'number', first);
  ok('phiếu mua: tổng tiền = cộng các phiếu (bỏ nháp, đã hủy)', Math.round(first.totalValue) === sum('total'), [first.totalValue, sum('total')]);
  ok('phiếu mua: còn nợ = cộng các phiếu (bỏ nháp, đã hủy)', Math.round(first.totalDebt) === sum('debt'), [first.totalDebt, sum('debt')]);
}
r = await ql.get(`/api/quan-ly/mon-huy?from=${weekAgo}&to=${today}`);
ok('quản lý xem món hủy', r.status === 200 && Array.isArray(r.body.items) && typeof r.body.totalAmount === 'number', r.body);
r = await ql.get('/api/quan-ly/mon-huy?from=2026-01-01&to=2026-12-31');
ok('món hủy: khoảng > 62 ngày → 422', r.status === 422, r.status);

/* ---------------- Quản lý KHÔNG sửa được */
r = await ql.post('/api/thu-ngan/attendance', { userId: '2', date: today, checkIn: '08:00', checkOut: '12:00', note: 'Thử' });
ok('quản lý thêm chấm công → 403', r.status === 403, r.status);
if (period) {
  r = await ql.post(`/api/thu-ngan/payroll/${period.id}/recalculate`);
  ok('quản lý tính lại bảng lương → 403', r.status === 403, r.status);
}
r = await ql.post('/api/kho/purchase-orders', {});
ok('quản lý tạo phiếu mua → 403', r.status === 403, r.status);
if (inv) {
  r = await ql.post(`/api/thu-ngan/invoices/${inv.id}/cancel`, { reason: 'Quản lý thử hủy' });
  ok('quản lý hủy hóa đơn → 403', r.status === 403, r.status);
}

/* ---------------- Vai trò khác không xem trang món hủy của quản lý */
r = await tn.get('/api/quan-ly/mon-huy');
ok('thu ngân xem món hủy của quản lý → 403', r.status === 403, r.status);
r = await kho.get('/api/thu-ngan/invoices');
ok('kho không xem hóa đơn → 403', r.status === 403, r.status);

/* ---------------- #38 sắp xếp nguyên liệu */
r = await kho.get('/api/kho/ingredients?status=active&sort=name');
const names = r.body.items.map((i) => i.name);
ok('sắp xếp theo tên tăng dần', r.status === 200 && names.every((n, i) => i === 0 || names[i - 1].toLowerCase() <= n.toLowerCase()), names.slice(0, 5));
r = await kho.get('/api/kho/ingredients?status=active&sort=-onHand');
const qty = r.body.items.map((i) => i.onHand);
ok('sắp xếp theo tồn giảm dần', r.status === 200 && qty.every((q, i) => i === 0 || qty[i - 1] >= q), qty.slice(0, 5));

console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
