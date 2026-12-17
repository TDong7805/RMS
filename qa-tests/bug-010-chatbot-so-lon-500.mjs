// BUG-010: chatbot công khai (website, trang QR) trả 500 khi câu hỏi có số người vượt int ("99999999999 người").
import { client, sql, verdict } from './lib.mjs';

const anon = client();
const site = await anon.req('POST', '/api/public/site/assistant', { message: '99999999999 người' });
const token = sql("SELECT qr_token FROM dining_tables WHERE qr_token IS NOT NULL ORDER BY id LIMIT 1");
const qr = await anon.req('POST', `/api/public/qr/${token}/assistant`, { message: '99999999999 người' });
verdict('BUG-010', site.status === 500 || qr.status === 500, `website → ${site.status}; QR → ${qr.status} ${JSON.stringify(qr.data)}`);
