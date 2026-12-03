/**
 * Cấu hình chung cho bộ kiểm thử API (xem tests/README.md).
 *
 *  RMS_API      địa chỉ backend, mặc định http://localhost:8080 (dev-test.bat chạy ở cổng này)
 *  RMS_TEST_DB  CSDL backend đang dùng, mặc định rms_test — KHÔNG chạy trên rms_db (kiểm thử tạo / sửa / xóa dữ liệu)
 *  MYSQL_BIN    đường dẫn mysql.exe (mặc định MySQL 8.0 trên Windows, hoặc "mysql" trong PATH)
 *  MYSQL_PWD    mật khẩu MySQL; bỏ trống thì đọc DB_USER / DB_PASSWORD trong backend/.env.properties (không in ra)
 *  RMS_UPLOADS  thư mục ảnh của backend đang chạy (để kiểm file ảnh); mặc định backend/uploads-test
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../..');
export const FIXTURES = path.resolve(HERE, '../fixtures');
export const BASE = (process.env.RMS_API || 'http://localhost:8080').replace(/\/$/, '');
export const DB = process.env.RMS_TEST_DB || 'rms_test';
export const UPLOADS = process.env.RMS_UPLOADS || path.join(ROOT, 'backend', 'uploads-test');
/** Thư mục tạm cho file tải về trong lúc kiểm thử (file mẫu Excel, file dòng lỗi…). */
export const OUT = mkdtempSync(path.join(tmpdir(), 'rms-test-'));

if (DB === 'rms_db') {
  console.error('Không chạy kiểm thử trên rms_db (dữ liệu thật). Chạy dev-test.bat rồi đặt RMS_TEST_DB=rms_test.');
  process.exit(2);
}

function envProps() {
  const f = path.join(ROOT, 'backend', '.env.properties');
  if (!existsSync(f)) return {};
  const out = {};
  for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
const props = envProps();
const MYSQL = process.env.MYSQL_BIN
  || (existsSync('C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe') ? 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe' : 'mysql');
const MYSQL_ENV = { ...process.env, MYSQL_PWD: process.env.MYSQL_PWD ?? props.DB_PASSWORD ?? '' };
const MYSQL_USER = process.env.MYSQL_USER || props.DB_USER || 'root';

/** Chạy câu SQL trên CSDL kiểm thử, trả về dòng cuối (một giá trị) — dùng để chuẩn bị / đối chiếu dữ liệu. */
export function sql(q) {
  const out = execFileSync(MYSQL, ['-u', MYSQL_USER, '--default-character-set=utf8mb4', DB, '-N', '-e', q], { encoding: 'utf8', env: MYSQL_ENV }).trim();
  return out.split(/\r?\n/).pop() ?? '';
}

/**
 * Từ V22, thu ngân / bếp / phục vụ phải đã chấm công vào ca mới làm việc trong ca. Bộ kiểm thử giả lập "đã vào ca" bằng
 * lượt chấm công mở (ghi chú 'Vào ca (kiểm thử)'); gọi fakeClockOut() ở cuối bộ để không ảnh hưởng bộ chấm công – lương.
 */
export function fakeClockIn(roles = ['cashier', 'kitchen']) {
  const list = roles.map((r) => `'${r}'`).join(',');
  sql(`INSERT INTO attendances (user_id, work_date, check_in, source, note)
       SELECT u.id, CURDATE(), NOW() - INTERVAL 1 MINUTE, 'manual', 'Vào ca (kiểm thử)' FROM users u JOIN roles r ON r.id = u.role_id
       WHERE r.code IN (${list}) AND u.status = 'active' AND u.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM attendances a WHERE a.user_id = u.id AND a.note = 'Vào ca (kiểm thử)'); SELECT 1`);
}

export function fakeClockOut() {
  sql("DELETE FROM attendances WHERE note = 'Vào ca (kiểm thử)'; SELECT 1");
}

/**
 * Cho nhà hàng "đang mở cửa" cả ngày hôm nay (để chạy kiểm thử gọi món vào ban đêm). Trả hàm khôi phục giờ cũ — gọi ở cuối bộ.
 */
export function openAllDayToday() {
  const dow = Number(sql('SELECT DAYOFWEEK(CURDATE()) - 1'));
  const before = sql(`SELECT CONCAT(is_open, ',', open_time, ',', close_time) FROM opening_hours WHERE day_of_week = ${dow}`).split(',');
  sql(`UPDATE opening_hours SET is_open = 1, open_time = '00:00:00', close_time = '23:59:59' WHERE day_of_week = ${dow}; SELECT 1`);
  return () => sql(`UPDATE opening_hours SET is_open = ${before[0]}, open_time = '${before[1]}', close_time = '${before[2]}' WHERE day_of_week = ${dow}; SELECT 1`);
}

/** Đặt mã PIN cho một tài khoản (đăng nhập bằng mật khẩu mẫu), mở khóa PIN nếu đang khóa. Trả id người đó. */
export async function ensurePin(username, pin = '1234') {
  const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password: 'Rms@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const s = await fetch(BASE + '/api/auth/pin', { method: 'PUT', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ currentPassword: 'Rms@2026', pin }) });
  if (s.status !== 200) throw new Error(`Không đặt được PIN cho ${username}: ${s.status}`);
  return sql(`SELECT id FROM users WHERE username = '${username}'`);
}

/**
 * Màn thu ngân dùng chung phải chọn "người đứng máy" (PIN) trước khi thu tiền / hủy (đợt Thu ngân, V31).
 * `post(path, body)` là hàm gọi POST bằng phiên của khu.thu.ngan. Mặc định chọn linh.tran.
 */
export async function standAtCounter(post, username = 'linh.tran') {
  const id = await ensurePin(username);
  const r = await post('/api/thu-ngan/operator', { userId: id, pin: '1234' });
  if (r.status !== 200) throw new Error('Không chọn được người đứng máy: ' + JSON.stringify(r));
  return id;
}
