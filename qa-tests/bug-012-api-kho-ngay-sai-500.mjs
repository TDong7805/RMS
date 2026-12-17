// BUG-012: bốn API kho trả 500 khi tham số ngày sai định dạng (các API khác trả 422).
import { login, verdict } from './lib.mjs';

const kho = await login('thao.bui');
const paths = ['/api/kho/receipts?from=abc', '/api/kho/issues?from=abc', '/api/kho/dashboard?from=abc', '/api/kho/stock-summary?from=2026-13-45'];
const out = [];
for (const p of paths) out.push(`${p} → ${(await kho.req('GET', p)).status}`);
const quay = await login('khu.thu.ngan');
const cashier = await quay.req('GET', '/api/thu-ngan/invoices?from=abc');
verdict('BUG-012', out.some((s) => s.endsWith('500')), out.join('\n') + `\n(đối chứng) /api/thu-ngan/invoices?from=abc → ${cashier.status}`);
