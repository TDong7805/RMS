// [18-thu-ngan-nghiep-vu.mjs] Đợt Thu ngân (kế hoạch 04/12/2026): tiền đưa thiếu, người đứng máy + PIN, hủy món đã nấu,
// giảm giá, hoàn tiền, khách bỏ về, tách hóa đơn, kết ca kiểm két, khách gọi nhân viên về quầy.
// Mỗi phần tự mở bàn trống, gọi món qua QR, cho bếp làm xong rồi lập hóa đơn — chạy lại được.
import { BASE, sql, fakeClockIn, fakeClockOut, openAllDayToday } from '../lib/env.mjs';
fakeClockIn();
const restoreHours = openAllDayToday();
sql("UPDATE system_settings SET setting_value='false' WHERE setting_key='order.require_confirm'; SELECT 1");

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'} ${n}${c ? '' : ' — ' + JSON.stringify(x).slice(0, 400)}`); };
const j = async (r) => ({ status: r.status, body: await r.json().catch(() => null) });
const pub = (p, body) => fetch(BASE + '/api/public/qr/' + p, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
async function login(user) {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = (method) => (path, body) => fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) }).then(j);
  return { get: call('GET'), post: call('POST'), put: call('PUT'), patch: call('PATCH'), del: call('DELETE') };
}
const tn = await login('khu.thu.ngan');
const bep = await login('khu.bep');

/** Mở một bàn trống, gọi `qtys.length` món (số lượng theo qtys) qua QR, bếp làm xong. Trả { tableId, orderId, items, dishes }. */
async function servedOrder(qtys = [1]) {
  const t = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.qr_token IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.id LIMIT 1`);
  const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${t}`);
  await tn.post(`/api/thu-ngan/tables/${t}/open`, {});
  const dishes = (await pub(token + '/menu')).body.dishes.filter((d) => !d.soldOut);
  const sent = await pub(token + '/orders', { items: qtys.map((qty, i) => ({ dishId: dishes[i].id, qty })) });
  if (!sent.body?.items) throw new Error("gọi món lỗi: " + JSON.stringify(sent));
  const ids = sent.body.items.map((i) => i.id);
  await bep.post('/api/bep/items/start', { ids });
  await bep.post('/api/bep/items/complete', { ids });
  return { tableId: Number(t), token, orderId: sent.body.id, items: sent.body.items, dishes };
}

/* ------------------------------------------------------------------ Việc 1: tiền khách đưa thiếu */
{
  const o = await servedOrder([1]);
  const inv = (await tn.post(`/api/thu-ngan/orders/${o.orderId}/invoice`, { vatCompany: '', vatTaxCode: '' })).body;
  let r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total, cashGiven: inv.total - 1000 }] });
  ok('pay: tiền đưa thiếu → 422 tại ô tiền khách đưa', r.status === 422 && r.body.fields?.['payments.0.cashGiven'], r);
  r = await tn.post(`/api/thu-ngan/invoices/${inv.id}/pay`, { payments: [{ method: 'cash', amount: inv.total, cashGiven: null }] });
  ok('pay: không nhập tiền đưa → coi như đưa vừa đủ → 200', r.status === 200 && r.body.status === 'paid', r);
}

fakeClockOut();
restoreHours();
console.log(`\n${pass} PASS, ${fail} FAIL`);
