// BUG-011: chatbot website không giới hạn tần suất; mỗi câu ghi 2 dòng vào chat_messages.
import { client, sql, verdict } from './lib.mjs';

const before = Number(sql('SELECT COUNT(*) FROM chat_messages'));
const anon = client();
const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => anon.req('POST', '/api/public/site/assistant', { message: `qa spam ${i} món nào ngon` })));
const ok = rs.filter((r) => r.status === 200).length;
const after = Number(sql('SELECT COUNT(*) FROM chat_messages'));
verdict('BUG-011', ok === 40, `40 câu từ một máy trong ~1 giây → ${ok} lần 200, 0 lần 429; chat_messages tăng ${after - before} dòng`);
