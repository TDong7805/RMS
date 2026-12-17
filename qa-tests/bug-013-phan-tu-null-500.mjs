// BUG-013: các API ghi trả 500 khi mảng dòng có phần tử null — gồm cả API gửi món QR công khai (không cần đăng nhập).
import { client, login, sql, verdict } from './lib.mjs';
import { openAllDay } from '../tests/lib/env.mjs';

openAllDay('qa013');
const kho = await login('thao.bui');
const out = [];
for (const p of ['/api/kho/issues', '/api/kho/purchase-orders', '/api/kho/receipts/direct']) {
  out.push(`${p} → ${(await kho.req('POST', p, { lines: [null], items: [null] })).status}`);
}
const token = sql(`SELECT t.qr_token FROM dining_tables t JOIN orders o ON o.table_id = t.id AND o.status = 'open'
  WHERE t.qr_token IS NOT NULL ORDER BY t.id LIMIT 1`) || sql('SELECT qr_token FROM dining_tables WHERE qr_token IS NOT NULL LIMIT 1');
out.push(`POST /api/public/qr/{token}/orders (khách, không đăng nhập) → ${(await client().req('POST', `/api/public/qr/${token}/orders`, { items: [null] })).status}`);
verdict('BUG-013', out.some((s) => s.endsWith('500')), out.join('\n'));
