// BUG-009: giới hạn "3 lịch sắp tới mỗi SĐT" khi đặt bàn công khai bị vượt bằng cách viết số dạng +84; hệ thống tạo
// thêm một hồ sơ khách trùng người.
import { client, sql, localDate, rnd, verdict } from './lib.mjs';

const anon = client();
const phone = '0913' + String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
let k = 0;
const send = (p) => anon.req('POST', '/api/public/reservations',
  { customerName: 'QA ' + rnd(), phone: p, guests: 2, date: localDate(8 + k), time: '12:00' },
  { 'X-Forwarded-For': `10.99.${Math.floor(Math.random() * 200)}.${++k}` }); // tránh giới hạn IP (xem BUG-006)
const res = [];
for (let i = 0; i < 4; i++) res.push((await send(phone)).status);
const plus = await send('+84' + phone.slice(1));
const customers = sql(`SELECT GROUP_CONCAT(phone) FROM customers WHERE phone IN ('${phone}', '+84${phone.slice(1)}')`);
verdict('BUG-009', res[3] === 409 && plus.status === 201,
  `${phone} ×4 → ${res.join(',')}; +84${phone.slice(1)} → ${plus.status} ${plus.data?.code ?? ''}; hồ sơ khách: ${customers}`);
