// BUG-003 (mới): hóa đơn được Quản lý giảm 100% (tổng 0 đ) không thanh toán được → bàn kẹt ở "chờ thanh toán".
// Chuẩn bị: mở một bàn trống, gửi 1 món qua QR (mở giờ cả ngày tạm thời), đánh dấu món đã xong bằng SQL (lối tắt chuẩn bị dữ liệu).
import { client, login, sql, fakeClockIn, verdict } from './lib.mjs';
import { openAllDay } from '../tests/lib/env.mjs';

openAllDay('qa003');
fakeClockIn(['cashier']);
const mgr = await login('tuan.nguyen');
const quay = await login('khu.thu.ngan');
const table = sql(`SELECT t.id FROM dining_tables t WHERE t.status = 'available' AND t.qr_token IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.table_id = t.id AND o.status = 'open') ORDER BY t.id LIMIT 1`);
const token = sql(`SELECT qr_token FROM dining_tables WHERE id = ${table}`);
let r = await quay.req('POST', `/api/thu-ngan/tables/${table}/open`, { guests: 2 });
if (r.status !== 200) throw new Error('Không mở được bàn: ' + JSON.stringify(r.data));
const orderId = r.data.id ?? sql(`SELECT id FROM orders WHERE table_id = ${table} AND status = 'open'`);
const dish = sql(`SELECT d.id FROM dishes d WHERE d.status = 'selling' AND d.price > 0
  AND NOT EXISTS (SELECT 1 FROM dish_ingredients di WHERE di.dish_id = d.id) ORDER BY d.id LIMIT 1`)
  || sql("SELECT id FROM dishes WHERE name LIKE 'Bò Úc tataki%' LIMIT 1");
r = await client().req('POST', `/api/public/qr/${token}/orders`, { items: [{ dishId: dish, qty: 1 }] });
if (r.status !== 200) throw new Error('Không gửi được món: ' + JSON.stringify(r.data));
sql(`UPDATE order_items SET status = 'done', completed_at = NOW() WHERE order_id = ${orderId} AND status <> 'cancelled'; SELECT 1`);

r = await quay.req('POST', `/api/thu-ngan/orders/${orderId}/invoice`, {});
if (r.status !== 200) throw new Error('Không lập được hóa đơn: ' + JSON.stringify(r.data));
const inv = r.data.id;
const subtotal = Number(sql(`SELECT subtotal FROM invoices WHERE id = ${inv}`));
r = await mgr.req('POST', `/api/quan-ly/hoa-don/${inv}/giam-gia`, { amount: subtotal, reason: 'Mời khách VIP của quán' });
const total = Number(sql(`SELECT total_amount FROM invoices WHERE id = ${inv}`));

const cashierId = sql("SELECT id FROM users WHERE username = 'linh.tran'");
const pin = sql("SELECT setting_value FROM system_settings WHERE setting_key = 'cashier.require_pin'");
if (pin === 'true') console.log('Lưu ý: đang bật PIN thu ngân; kết quả vẫn 422 ở ô payments trước khi kiểm PIN.');
const a = await quay.req('POST', `/api/thu-ngan/invoices/${inv}/pay`, { payments: [], cashierId });
const b = await quay.req('POST', `/api/thu-ngan/invoices/${inv}/pay`, { payments: [{ method: 'cash', amount: 0, cashGiven: 0 }], cashierId });
const status = sql(`SELECT status FROM invoices WHERE id = ${inv}`);
verdict('BUG-003', total === 0 && status === 'unpaid' && a.status === 422 && b.status === 422, [
  `Giảm ${subtotal} đ (100%) → tổng hóa đơn ${total} đ`,
  `Thu với 0 khoản → ${a.status} ${JSON.stringify(a.data?.fields)}`,
  `Thu 1 khoản tiền mặt 0 đ → ${b.status} ${JSON.stringify(b.data?.fields)}`,
  `Trạng thái hóa đơn: ${status} (bàn vẫn khóa, không đóng được đơn)`,
].join('\n'));
