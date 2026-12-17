// BUG-007: người không đăng nhập gõ sai 5 lần là khóa được đăng nhập của bất kỳ nhân viên nào trong 5 phút
// (chủ tài khoản nhập đúng mật khẩu cũng bị 429). Tạo tài khoản phụ để không khóa tài khoản mẫu.
import { client, login, verdict, rnd, PW } from './lib.mjs';

const mgr = await login('tuan.nguyen');
const username = 'qa.lock.' + rnd();
const created = await mgr.req('POST', '/api/accounts', { username, fullName: 'QA Khóa tài khoản', email: `${username}@qa.vn`,
  role: 'warehouse', password: PW, confirmPassword: PW });
if (created.status !== 200) throw new Error('Không tạo được tài khoản phụ: ' + JSON.stringify(created.data));
// Người lạ và chủ tài khoản ở HAI máy khác nhau (giả IP qua X-Forwarded-For — bài gọi từ chính máy chủ, proxy cùng máy được tin).
for (let i = 0; i < 5; i++) await client({ 'X-Forwarded-For': '203.0.113.7' }).req('POST', '/api/auth/login', { username, password: 'nguoi-la-' + i });
const owner = await client({ 'X-Forwarded-For': '198.51.100.20' }).req('POST', '/api/auth/login', { username, password: PW });
verdict('BUG-007', owner.status === 429, `Sau 5 lần người lạ gõ sai, chủ tài khoản nhập ĐÚNG mật khẩu → ${owner.status} "${owner.data?.message}"`);
