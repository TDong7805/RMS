// BUG-014: đặt bàn nhận giờ lệch bước khung giờ (19:07 khi bước 30 phút).
// BUG-015: areaId sai định dạng ("abc") bị bỏ qua im lặng, hệ thống tự chọn khu.
// BUG-016: chatbot trả 409 (lỗi nghiệp vụ) thay vì 422 khi câu hỏi rỗng.
import { client, localDate, rnd, verdict } from './lib.mjs';

const anon = client();
let k = 0;
const book = (o) => anon.req('POST', '/api/public/reservations',
  { customerName: 'QA ' + rnd(), phone: '09' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0'), guests: 2, date: localDate(12 + k), time: '12:00', ...o },
  { 'X-Forwarded-For': `10.98.0.${++k}` });
const odd = await book({ time: '19:07' });
const area = await book({ areaId: 'abc' });
const empty = await anon.req('POST', '/api/public/site/assistant', { message: '' });

const r14 = odd.status === 201, r15 = area.status === 201, r16 = empty.status === 409;
console.log(`BUG-014: ${r14 ? 'REPRODUCED' : 'NOT REPRODUCED'} — 19:07 → ${odd.status} ${odd.data?.dateTime ?? JSON.stringify(odd.data)}`);
console.log(`BUG-015: ${r15 ? 'REPRODUCED' : 'NOT REPRODUCED'} — areaId "abc" → ${area.status} khu ${area.data?.areaName ?? JSON.stringify(area.data)}`);
console.log(`BUG-016: ${r16 ? 'REPRODUCED' : 'NOT REPRODUCED'} — câu hỏi rỗng → ${empty.status} ${JSON.stringify(empty.data)}`);
verdict('BUG-014/015/016', r14 || r15 || r16);
