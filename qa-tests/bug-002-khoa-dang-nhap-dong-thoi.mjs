// BUG-002: khóa đăng nhập sau 5 lần sai không có tác dụng khi gửi nhiều yêu cầu cùng lúc.
// Dùng một tên đăng nhập ngẫu nhiên (không tồn tại) để không khóa tài khoản thật.
import { client, verdict, rnd } from './lib.mjs';

const username = 'qa.bf.' + rnd();
const rs = await Promise.all(Array.from({ length: 30 }, (_, i) =>
  client().req('POST', '/api/auth/login', { username, password: 'doan-mat-khau-' + i })));
const tally = {};
rs.forEach((r) => (tally[r.status] = (tally[r.status] ?? 0) + 1));
const checked = tally[401] ?? 0; // mỗi 401 = một mật khẩu đã được so thật
verdict('BUG-002', checked > 5, `30 lần sai gửi đồng thời → ${JSON.stringify(tally)} (đúng luật: tối đa 5 lần 401, còn lại 429)`);
