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
  const run = () => execFileSync(MYSQL, ['-u', MYSQL_USER, '--default-character-set=utf8mb4', DB, '-N', '-e', q], { encoding: 'utf8', env: MYSQL_ENV }).trim();
  let out = run();
  // mysql.exe trên Windows thỉnh thoảng thoát mã 0 mà stdout rỗng (đo được ~1/vài trăm lần) → bộ test hỏng ngẫu nhiên.
  // Câu chỉ đọc thì hỏi lại một lần; câu có ghi (INSERT …; SELECT …) không chạy lại để khỏi ghi hai lần.
  if (!out && /^\s*SELECT\b/i.test(q) && !/;\s*\S/.test(q)) out = run();
  return out.split(/\r?\n/).pop() ?? '';
}

/**
 * Giả lập "đã vào ca" bằng lượt chấm công mở (ghi chú 'Vào ca (kiểm thử)'). Chỉ phục vụ bắt buộc vào ca mới được ghi
 * (WaiterGuard); màn quầy / màn bếp dùng chung không bị chặn (bỏ từ commit 0f6adb8), lượt vào ca của thu ngân còn dùng cho
 * các bước về người đang trong ca (danh sách người đứng máy). Gọi fakeClockOut() ở cuối bộ để không ảnh hưởng bộ chấm công – lương.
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
 * Từ V35 món chỉ gọi được khi Bếp & quầy còn đủ nguyên liệu (KitchenStock). Các bộ chạy trước gọi món làm tồn ở bếp cạn
 * dần, nên bộ nào cần gọi một món cụ thể với số lượng nhất định thì gọi hàm này trước: bảo đảm Bếp & quầy đủ cho
 * `portions` phần mỗi món trong `dishIds`. Ghi qua sổ kho như nghiệp vụ thật (không sửa tồn trực tiếp): thiếu ở kho chính
 * thì nhập thêm ('import'), rồi chuyển lên bếp ('transfer'). Ghi chú 'Kiểm thử: bổ sung Bếp & quầy'.
 */
export function topUpKitchen(dishIds, portions = 20) {
  const ids = [...new Set(dishIds.map(String))].filter(Boolean);
  if (!ids.length) return;
  const rows = sql(`SELECT GROUP_CONCAT(CONCAT_WS(',', i.id, need, i.kitchen_qty, i.stock_qty) SEPARATOR ';') FROM ingredients i
    JOIN (SELECT ingredient_id, SUM(quantity) * ${Number(portions)} AS need FROM dish_ingredients WHERE dish_id IN (${ids.join(',')}) GROUP BY ingredient_id) n
      ON n.ingredient_id = i.id`);
  if (!rows || rows === 'NULL') return;
  const r3 = (x) => Math.ceil(x * 1000) / 1000;
  const stmts = [];
  for (const row of rows.split(';')) {
    const [id, need, kitchen, stock] = row.split(',').map(Number);
    if (kitchen >= need) continue;
    const add = r3(need - kitchen);
    const main = stock - kitchen;
    if (main < add) stmts.push(`INSERT INTO stock_transactions (ingredient_id, txn_type, move_type, quantity_change, kitchen_change, reason) VALUES (${id}, 'import', 'adjust', ${r3(add - main).toFixed(3)}, 0, 'Kiểm thử: bổ sung Bếp & quầy')`);
    stmts.push(`INSERT INTO stock_transactions (ingredient_id, txn_type, move_type, quantity_change, kitchen_change, reason) VALUES (${id}, 'transfer', 'transfer_in', 0, ${add.toFixed(3)}, 'Kiểm thử: bổ sung Bếp & quầy')`);
  }
  if (stmts.length) sql(`${stmts.join('; ')}; SELECT 1`);
}

/** Ngày "yyyy-mm-dd" theo giờ máy (= giờ nhà hàng), lệch n ngày. Không dùng toISOString(): 0–7 giờ sáng nó còn là hôm qua. */
export function localDate(n = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Bộ có gửi món qua QR: khách chỉ gửi được trong giờ mở cửa, nên chạy khuya sẽ hỏng. Gọi openAllDay('tên') ở đầu bộ:
 * lưu giờ mở cửa sang bảng tạm _oh_<tên>, mở cả 7 ngày 00:00–23:59:59. Giờ cũ tự trả lại khi bộ kết thúc (kể cả bị
 * ngắt giữa chừng); lần chạy trước bị ngắt còn sót bảng tạm thì trả lại trước rồi mới lưu.
 */
export function openAllDay(tag) {
  const t = `_oh_${tag}`;
  restoreHours(tag);
  sql(`CREATE TABLE ${t} AS SELECT * FROM opening_hours;
       UPDATE opening_hours SET is_open = 1, open_time = '00:00:00', close_time = '23:59:59'; SELECT 1`);
  process.on('exit', () => restoreHours(tag));
}

export function restoreHours(tag) {
  const t = `_oh_${tag}`;
  const has = sql(`SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = '${t}'`);
  if (has !== '1') return;
  sql(`DELETE FROM opening_hours; INSERT INTO opening_hours SELECT * FROM ${t}; DROP TABLE ${t}; SELECT 1`);
}
