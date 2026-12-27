// Sinh bộ Postman cho RMS: RMS.postman_collection.json + RMS-test.postman_environment.json (21/12/2026).
// Sửa request ở file này rồi chạy lại:   node tests/postman/tao-collection.mjs
// Chạy thử cả bộ không cần Postman:       node tests/postman/chay-thu.mjs   (xem docs/kiem-thu/HUONG_DAN_POSTMAN.md)
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PASS = '{{password}}';

/* ---------- khung một request ---------- */
function req(name, method, url, { body, test = [], pre = [], desc = '' } = {}) {
  const item = {
    name,
    request: {
      method,
      header: body === undefined ? [] : [{ key: 'Content-Type', value: 'application/json' }],
      url: { raw: '{{baseUrl}}' + url, host: ['{{baseUrl}}'], path: url.replace(/\?.*$/, '').split('/').filter(Boolean),
             ...(url.includes('?') ? { query: url.split('?')[1].split('&').map((kv) => { const [key, value = ''] = kv.split('='); return { key, value }; }) } : {}) },
      description: desc,
    },
    event: [],
  };
  if (body !== undefined) item.request.body = { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } };
  if (pre.length) item.event.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } });
  if (test.length) item.event.push({ listen: 'test', script: { type: 'text/javascript', exec: test } });
  return item;
}
const status = (...codes) => codes.length === 1
  ? `pm.test('Mã HTTP ${codes[0]}', () => pm.response.to.have.status(${codes[0]}));`
  : `pm.test('Mã HTTP ${codes.join(' hoặc ')}', () => pm.expect([${codes.join(', ')}]).to.include(pm.response.code));`;
const login = (user, label) => req(`Đăng nhập ${label} (${user})`, 'POST', '/api/auth/login', {
  body: { username: user, password: PASS },
  desc: `Đăng nhập bằng tài khoản mẫu ${user}. Postman tự lưu cookie RMS_SESSION; các request sau dùng phiên này cho tới khi đăng nhập tài khoản khác.`,
  test: [status(200), `pm.test('Đúng tài khoản ${user}', () => pm.expect(pm.response.json().username).to.eql('${user}'));`],
});
const folder = (name, description, item) => ({ name, description, item });

/* ---------- 00. Chuẩn bị ---------- */
const f00 = folder('00. Chuẩn bị và kiểm tra kết nối', 'Chạy đầu tiên. Xóa phiên cũ trong cookie của Postman, kiểm backend đang chạy.', [
  req('Đăng xuất phiên cũ (nếu có)', 'POST', '/api/auth/logout', { test: [status(200, 204, 401)],
    desc: 'Chưa đăng nhập thì trả 401, vẫn tính là đạt. Mục đích: bắt đầu từ trạng thái chưa đăng nhập.' }),
  req('Backend đang chạy: thông tin nhà hàng công khai', 'GET', '/api/public/site', { test: [status(200),
    "pm.test('Có tên nhà hàng', () => pm.expect(pm.response.json().brand?.name || pm.response.json().name).to.be.a('string'));"] }),
  req('Chưa đăng nhập gọi API nội bộ → 401', 'GET', '/api/auth/me', { test: [status(401),
    "pm.test('Có câu báo lỗi', () => pm.expect(pm.response.json().message).to.be.a('string'));"] }),
]);

/* ---------- 01. Đăng nhập, phân quyền ---------- */
const f01 = folder('01. Đăng nhập và phân quyền', 'Sai mật khẩu, đăng nhập đúng, xem tài khoản đang đăng nhập, gọi sai khu (403), dữ liệu sai (422).', [
  req('Sai mật khẩu → 401', 'POST', '/api/auth/login', { body: { username: 'tuan.nguyen', password: 'SaiMatKhau!1' },
    test: [status(401), "pm.test('Báo sai tên đăng nhập hoặc mật khẩu', () => pm.expect(pm.response.json().message).to.be.a('string'));"],
    desc: 'Lưu ý: sai 5 lần liên tiếp từ cùng máy thì bị chặn 5 phút. Đừng bấm request này quá nhiều lần.' }),
  login('tuan.nguyen', 'Quản lý'),
  req('Tài khoản đang đăng nhập', 'GET', '/api/auth/me', { test: [status(200), "pm.test('Là Quản lý', () => pm.expect(pm.response.json().username).to.eql('tuan.nguyen'));"] }),
  req('Quản lý ghi vào khu Kho → 403', 'POST', '/api/kho/ingredients', { body: { name: 'Không được tạo' },
    test: [status(403)], desc: 'Quyền theo đường dẫn: /api/kho/** chỉ tài khoản Kho được ghi (Quản lý chỉ xem).' }),
  req('Thêm món thiếu dữ liệu → 422 kèm ô lỗi', 'POST', '/api/dishes', { body: { name: '', price: -1 },
    test: [status(422), "pm.test('Có lỗi tại ô name', () => pm.expect(pm.response.json().fields).to.have.property('name'));"] }),
]);

/* ---------- 02. Quản lý ---------- */
const f02 = folder('02. Quản lý nhà hàng', 'Đang đăng nhập Quản lý (thư mục 01). Danh mục, món ăn, bàn, số liệu, cấu hình gọi món.', [
  req('Danh mục món', 'GET', '/api/dish-categories', { test: [status(200),
    "const list = pm.response.json(); const arr = Array.isArray(list) ? list : list.items;",
    "pm.test('Có danh mục', () => pm.expect(arr.length).to.be.above(0));",
    "pm.environment.set('categoryId', arr[0].id);"] }),
  req('Danh sách món (phân trang)', 'GET', '/api/dishes?page=1', { test: [status(200),
    "const j = pm.response.json();",
    "pm.test('Dạng phân trang {items, total, page, pageCount}', () => { pm.expect(j.items).to.be.an('array'); pm.expect(j.total).to.be.a('number'); });"] }),
  req('Thêm món', 'POST', '/api/dishes', { body: { name: 'Món thử Postman {{$timestamp}}', categoryId: '{{categoryId}}', price: 50000, image: null, status: 'selling' },
    test: [status(200), "const d = pm.response.json();", "pm.test('Id dạng chuỗi', () => pm.expect(d.id).to.be.a('string'));",
      "pm.environment.set('newDishId', d.id);"] }),
  req('Xem món vừa thêm', 'GET', '/api/dishes/{{newDishId}}', { test: [status(200), "pm.test('Giá 50.000', () => pm.expect(pm.response.json().price).to.eql(50000));"] }),
  req('Ngừng bán món', 'PATCH', '/api/dishes/{{newDishId}}/status', { body: { status: 'stopped' },
    test: [status(200), "pm.test('Trạng thái stopped', () => pm.expect(pm.response.json().status).to.eql('stopped'));"] }),
  req('Xóa món vừa thêm', 'DELETE', '/api/dishes/{{newDishId}}', { test: [status(200, 204)] }),
  req('Bàn: chọn một bàn đang trống', 'GET', '/api/tables', { test: [status(200),
    "const all = pm.response.json(); const arr = Array.isArray(all) ? all : all.items;",
    "const t = arr.find((x) => x.status === 'available');",
    "pm.test('Có bàn trống', () => pm.expect(t).to.be.an('object'));",
    "pm.environment.set('tableId', t.id); pm.environment.set('qrToken', t.qrToken); pm.environment.set('tableCode', t.code);"],
    desc: 'Lưu tableId và qrToken (mã trong QR dán trên bàn) để dùng ở thư mục 03.' }),
  req('Số liệu tổng quan 30 ngày', 'GET', '/api/dashboard/overview?period=last30', { test: [status(200)] }),
  req('Cấu hình gọi món: lưu cấu hình hiện tại', 'GET', '/api/settings/ordering', { test: [status(200),
    "const s = pm.response.json();",
    "pm.environment.set('orderingBefore', JSON.stringify(s));",
    "pm.environment.set('orderingNoConfirm', JSON.stringify({ ...s, requireConfirm: false }));"],
    desc: 'Mặc định món khách gửi phải chờ phục vụ xác nhận (phục vụ cần chấm công khuôn mặt). Để thử luồng bằng Postman, bước sau tạm tắt bước xác nhận; thư mục 99 bật lại.' }),
  req('Tạm tắt bước xác nhận món', 'PUT', '/api/settings/ordering', { body: '{{orderingNoConfirm}}',
    test: [status(200), "pm.test('requireConfirm = false', () => pm.expect(pm.response.json().requireConfirm).to.eql(false));"] }),
]);

/* ---------- 03. Luồng gọi món ---------- */
const f03 = folder('03. Luồng gọi món: mở bàn → khách gọi → bếp → thu tiền',
  'Chạy theo thứ tự. Cần trong giờ mở cửa (dữ liệu mẫu: 10:00–22:00, T7 / CN 09:00–23:00) vì khách chỉ gọi món được trong giờ phục vụ.', [
  login('khu.thu.ngan', 'màn quầy thu ngân'),
  req('Thu ngân mở bàn', 'POST', '/api/thu-ngan/tables/{{tableId}}/open', { body: { guests: 2 },
    test: [status(200), "const j = pm.response.json();", "pm.environment.set('orderId', j.order.id);",
      "pm.test('Đơn đang mở', () => pm.expect(j.order.status).to.eql('open'));"] }),
  req('[Khách] Xem thực đơn qua mã QR', 'GET', '/api/public/qr/{{qrToken}}/menu', { test: [status(200),
    "const d = pm.response.json().dishes.find((x) => !x.soldOut);",
    "pm.test('Có món đang bán', () => pm.expect(d).to.be.an('object'));",
    "pm.environment.set('dishId', d.id);"],
    desc: 'API khách không cần đăng nhập; chỉ cần qrToken của bàn.' }),
  req('[Khách] Gửi giỏ món', 'POST', '/api/public/qr/{{qrToken}}/orders',
    { pre: ["pm.environment.set('submitId', 'postman-' + Date.now());"],
      body: { items: [{ dishId: '{{dishId}}', qty: 2, note: 'Postman' }], submitId: '{{submitId}}' },
      test: [status(200), "const it = pm.response.json().items.find((i) => i.note === 'Postman');",
        "pm.test('Món xuống bếp ngay (Chờ chế biến)', () => pm.expect(it.status).to.eql('pending'));",
        "pm.environment.set('itemId', it.id); pm.environment.set('itemCount', pm.response.json().items.length);"],
      desc: 'submitId: mã của lần gửi (chống gửi trùng, V45).' }),
  req('[Khách] Gửi lại cùng submitId → không thêm món', 'POST', '/api/public/qr/{{qrToken}}/orders',
    { body: { items: [{ dishId: '{{dishId}}', qty: 2, note: 'Postman' }], submitId: '{{submitId}}' },
      test: [status(200), "pm.test('Số món không đổi', () => pm.expect(pm.response.json().items.length).to.eql(Number(pm.environment.get('itemCount'))));"] }),
  req('[Khách] Số lượng lẻ 1.5 → 422', 'POST', '/api/public/qr/{{qrToken}}/orders',
    { body: { items: [{ dishId: '{{dishId}}', qty: 1.5 }] },
      test: [status(422), "pm.test('Lỗi tại items.0.qty', () => pm.expect(pm.response.json().fields).to.have.property('items.0.qty'));"] }),
  login('khu.bep', 'màn bếp'),
  req('Bếp: hàng chờ', 'GET', '/api/bep/queue', { test: [status(200)] }),
  req('Bếp bắt đầu làm', 'POST', '/api/bep/items/start', { body: { ids: ['{{itemId}}'] }, test: [status(200)] }),
  req('Bếp làm xong', 'POST', '/api/bep/items/complete', { body: { ids: ['{{itemId}}'] }, test: [status(200)] }),
  login('khu.thu.ngan', 'màn quầy thu ngân'),
  req('Xem trước hóa đơn', 'GET', '/api/thu-ngan/orders/{{orderId}}/invoice-preview', { test: [status(200)] }),
  req('Lập hóa đơn', 'POST', '/api/thu-ngan/orders/{{orderId}}/invoice', { body: { vatCompany: '', vatTaxCode: '' },
    test: [status(200), "const inv = pm.response.json();", "pm.environment.set('invoiceId', inv.id); pm.environment.set('invoiceTotal', inv.total);",
      "pm.test('Hóa đơn chưa thanh toán', () => pm.expect(inv.status).to.eql('unpaid'));"] }),
  req('[Khách] Gọi thêm khi đã lập hóa đơn → 409', 'POST', '/api/public/qr/{{qrToken}}/orders',
    { body: { items: [{ dishId: '{{dishId}}', qty: 1 }] }, test: [status(409)], desc: 'Đơn bị khóa khi có hóa đơn chưa thanh toán.' }),
  req('Danh sách người thu tiền', 'GET', '/api/thu-ngan/cashiers', { test: [status(200),
    "const j = pm.response.json();", "pm.test('Màn chung phải chọn người thu', () => pm.expect(j.required).to.eql(true));",
    "pm.environment.set('cashierId', j.items[0].id);"] }),
  req('Thu tiền thiếu người thu → 422', 'POST', '/api/thu-ngan/invoices/{{invoiceId}}/pay',
    { body: '{\n  "payments": [{ "method": "cash", "amount": {{invoiceTotal}}, "cashGiven": {{invoiceTotal}} }]\n}',
      test: [status(422), "pm.test('Lỗi tại cashierId', () => pm.expect(pm.response.json().fields).to.have.property('cashierId'));"] }),
  req('Thu tiền mặt', 'POST', '/api/thu-ngan/invoices/{{invoiceId}}/pay',
    { body: '{\n  "cashierId": "{{cashierId}}",\n  "payments": [{ "method": "cash", "amount": {{invoiceTotal}}, "cashGiven": {{invoiceTotal}} }]\n}',
      test: [status(200), "pm.test('Đã thanh toán', () => pm.expect(pm.response.json().status).to.eql('paid'));"] }),
  req('Hủy hóa đơn đã thanh toán → 409', 'POST', '/api/thu-ngan/invoices/{{invoiceId}}/cancel', { body: { reason: 'Thử hủy hóa đơn đã thu' },
    test: [status(409), "pm.test('Báo không hủy được', () => pm.expect(pm.response.json().message).to.match(/đã thanh toán/));"],
    desc: 'Thanh toán là bước cuối: hóa đơn đã thanh toán không sửa, không hủy.' }),
  req('Xem hóa đơn', 'GET', '/api/thu-ngan/invoices/{{invoiceId}}', { test: [status(200),
    "pm.test('Có khoản thu tiền mặt', () => pm.expect(pm.response.json().payments[0].method).to.eql('cash'));"] }),
]);

/* ---------- 04. Kho ---------- */
const f04 = folder('04. Kho', 'Đăng nhập tài khoản Kho, xem và thêm nguyên liệu.', [
  login('thao.bui', 'Kho'),
  req('Danh sách nguyên liệu', 'GET', '/api/kho/ingredients?page=1', { test: [status(200), "pm.test('Có danh sách', () => pm.expect(pm.response.json().items).to.be.an('array'));"] }),
  req('Thêm nguyên liệu có tồn đầu', 'POST', '/api/kho/ingredients', {
    body: { name: 'Nguyên liệu Postman {{$timestamp}}', group: 'meat', unit: 'kg', minLevel: 0, note: '', openingQty: 10, openingCost: 200000 },
    test: [status(200), "pm.environment.set('ingredientId', pm.response.json().id);"] }),
  req('Xem nguyên liệu vừa thêm', 'GET', '/api/kho/ingredients/{{ingredientId}}', { test: [status(200)] }),
  req('Thêm nguyên liệu thiếu tên → 422', 'POST', '/api/kho/ingredients', { body: { name: '', group: 'meat', unit: 'kg' },
    test: [status(422), "pm.test('Lỗi tại ô name', () => pm.expect(pm.response.json().fields).to.have.property('name'));"] }),
  req('Kho gọi API Quản lý → 403', 'GET', '/api/accounts', { test: [status(403)] }),
]);

/* ---------- 05. Website khách ---------- */
const f05 = folder('05. Website khách hàng (không cần đăng nhập)', 'API công khai của website.', [
  req('Thực đơn website, tìm không dấu', 'GET', '/api/public/site/menu?keyword=bo', { test: [status(200)] }),
  req('Đặt bàn thiếu thông tin → 422 theo từng ô', 'POST', '/api/public/reservations', { body: { customerName: '', phone: '123', guests: 0 },
    test: [status(422), "const f = pm.response.json().fields;",
      "pm.test('Lỗi ở họ tên và số điện thoại', () => { pm.expect(f).to.have.property('customerName'); pm.expect(f).to.have.property('phone'); });"],
    desc: 'Lưu ý: mỗi máy chỉ đặt bàn được 5 lần / 10 phút (429 khi vượt).' }),
]);

/* ---------- 99. Dọn ---------- */
const f99 = folder('99. Trả lại cấu hình và đăng xuất', 'Chạy cuối cùng.', [
  login('tuan.nguyen', 'Quản lý'),
  req('Bật lại bước xác nhận món như cũ', 'PUT', '/api/settings/ordering', { body: '{{orderingBefore}}', test: [status(200)] }),
  req('Đăng xuất', 'POST', '/api/auth/logout', { test: [status(200, 204)] }),
  req('Sau khi đăng xuất → 401', 'GET', '/api/auth/me', { test: [status(401)] }),
]);

const collection = {
  info: {
    name: 'RMS – Royal Beef (API)',
    description: 'Bộ request mẫu để kiểm thử API RMS bằng Postman. Hướng dẫn: docs/kiem-thu/HUONG_DAN_POSTMAN.md. '
      + 'Chỉ chạy trên backend test (CSDL rms_test), không chạy trên rms_db hay máy chủ thật.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  item: [f00, f01, f02, f03, f04, f05, f99],
};
const environment = {
  name: 'RMS test (localhost:8081)',
  values: [
    { key: 'baseUrl', value: 'http://localhost:8081', type: 'default', enabled: true },
    { key: 'password', value: 'Rms@2026', type: 'secret', enabled: true },
  ],
  _postman_variable_scope: 'environment',
};
writeFileSync(path.join(HERE, 'RMS.postman_collection.json'), JSON.stringify(collection, null, 2) + '\n');
writeFileSync(path.join(HERE, 'RMS-test.postman_environment.json'), JSON.stringify(environment, null, 2) + '\n');
const n = collection.item.reduce((a, f) => a + f.item.length, 0);
console.log(`Đã ghi RMS.postman_collection.json (${collection.item.length} thư mục, ${n} request) và RMS-test.postman_environment.json`);
