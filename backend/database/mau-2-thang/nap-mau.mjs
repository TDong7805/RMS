#!/usr/bin/env node
/* =====================================================================
   NẠP DỮ LIỆU MẪU 2 THÁNG (chỉ dùng khi phát triển / demo, [FAKE-DATA])

   node backend/database/mau-2-thang/nap-mau.mjs                 → nạp vào rms_test
   node backend/database/mau-2-thang/nap-mau.mjs --db rms_db     → sao lưu rms_db rồi hỏi lại trước khi nạp
   node backend/database/mau-2-thang/nap-mau.mjs --chi-ghi x.sql → chỉ ghi câu lệnh ra file, không nạp
   Backend dev tự gọi lệnh này (kèm --yes) một lần khi tạo CSDL trống không phải rms_test* — xem SampleDataAutoLoader.java.

   Cách làm: mô phỏng từng ngày, từ khoảng 60 ngày trước tới HÔM NAY (ngày chạy lệnh), rồi XÓA dữ liệu phát sinh cũ
   (đơn, hóa đơn, đặt bàn, ca làm, chấm công, lương, phiếu kho, công nợ, thông báo) và nạp bộ mới.
   Dữ liệu gốc giữ nguyên: món, công thức, nguyên liệu, nhà cung cấp, tài khoản, bàn, sơ đồ, website.

   - Khách theo giờ / thứ / mưa / ngày lễ (tham số đo ở tham-so.json); mỗi đơn ghi số khách; ~20% bàn có đặt trước.
   - Bán món trừ kho theo công thức (như app: trừ ở Bếp & quầy); mỗi sáng Kho chuyển hàng vào bếp; sắp hết thì lập
     phiếu mua → nhận hàng (đủ / thiếu / trễ) → trả nợ nhà cung cấp; kiểm kê hằng tuần; tồn không bao giờ âm.
   - Hôm nay giữ như bản mẫu cũ: bàn T03, VIP01, SV01 đang có khách; T-bone hết hàng, tạm hết trong ngày.
   - Cùng một ngày chạy thì ra cùng một bộ số (hạt ngẫu nhiên theo ngày).
   Mật khẩu MySQL đọc từ backend/.env.properties, không in ra màn hình.
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const REF = JSON.parse(fs.readFileSync(path.join(HERE, 'ref.json'), 'utf8'));
const P = JSON.parse(fs.readFileSync(path.join(HERE, 'tham-so.json'), 'utf8'));

/* ------------------------------------------------------------------ tham số dòng lệnh */
const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf(name); return i < 0 ? def : (argv[i + 1] ?? true); };
const DB = arg('--db', 'rms_test');
const ONLY_WRITE = arg('--chi-ghi', null);
const YES = argv.includes('--yes');
if (!/^[a-z0-9_]+$/.test(DB)) die('Tên CSDL không hợp lệ');

function die(msg) { console.error('LỖI: ' + msg); process.exit(1); }
function log(msg) { console.log(msg); }

/* ------------------------------------------------------------------ MySQL */
function env() {
  const f = path.join(ROOT, 'backend', '.env.properties');
  if (!fs.existsSync(f)) die('Chưa có backend/.env.properties');
  const cfg = {};
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=(.*)$/);
    if (m) cfg[m[1]] = m[2].trim();
  }
  return cfg;
}
const CFG = env();
function findBin(name) {
  const win = `C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\${name}.exe`;
  if (process.platform === 'win32' && fs.existsSync(win)) return win;
  return name;
}
const MYSQL = findBin('mysql');
const DUMP = findBin('mysqldump');
function conn() {
  const a = ['-u', CFG.DB_USER || 'root', '--default-character-set=utf8mb4'];
  if (CFG.DB_HOST) a.push('-h', CFG.DB_HOST);
  if (CFG.DB_PORT) a.push('-P', CFG.DB_PORT);
  return a;
}
const MYENV = { ...process.env, MYSQL_PWD: CFG.DB_PASSWORD || '' };
function query(sql) {
  const r = spawnSync(MYSQL, [...conn(), '-N', '-B', '-r', DB, '-e', sql], { env: MYENV, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) die('MySQL: ' + (r.stderr || '').trim());
  return r.stdout.split(/\r?\n/).filter(Boolean).map(l => l.split('\t'));
}
function json(sql) { return query(sql).map(r => JSON.parse(r[0])); }
function runFile(file) {
  const r = spawnSync(MYSQL, [...conn(), DB], { env: MYENV, input: fs.readFileSync(file), maxBuffer: 1 << 28, encoding: 'utf8' });
  if (r.status !== 0) die('Nạp thất bại: ' + (r.stderr || '').trim());
}

/* ------------------------------------------------------------------ ngẫu nhiên có hạt */
const TODAY = new Date(); TODAY.setHours(0, 0, 0, 0);
const NOW = new Date();
let seed = Number(`${TODAY.getFullYear()}${TODAY.getMonth() + 1}${TODAY.getDate()}`) ^ 0x5bd1e995;
function rnd() { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const chance = p => rnd() < p;
const pick = arr => arr[Math.floor(rnd() * arr.length)];
function gauss() { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function wpick(items, w = x => x.w) { const tot = items.reduce((s, x) => s + w(x), 0); let r = rnd() * tot; for (const x of items) { r -= w(x); if (r <= 0) return x; } return items[items.length - 1]; }
function wkey(obj) { return wpick(Object.entries(obj).map(([k, w]) => ({ k, w })), x => x.w).k; }

/* ------------------------------------------------------------------ ngày giờ */
const DAY = 86400000;
const addMin = (d, m) => new Date(d.getTime() + Math.round(m * 60000));
const addSec = (d, s) => new Date(d.getTime() + s * 1000);
const dayAt = (day, h, m = 0) => { const d = new Date(day); d.setHours(h, m, 0, 0); return d; };
const p2 = n => String(n).padStart(2, '0');
const dt = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
const ds = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const yymm = d => `${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}`;
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const prevMonthStart = new Date(TODAY.getFullYear(), TODAY.getMonth() - 1, 1);
const START = new Date(Math.min(TODAY.getTime() - 60 * DAY, prevMonthStart.getTime()));
START.setHours(0, 0, 0, 0);
const DAYS = [];
for (let d = new Date(START); d <= TODAY; d = new Date(d.getTime() + DAY)) { d.setHours(0, 0, 0, 0); DAYS.push(new Date(d)); }
const dayIndex = d => Math.round((new Date(d).setHours(0, 0, 0, 0) - START.getTime()) / DAY);
const daysAgo = d => Math.round((TODAY.getTime() - new Date(d).setHours(0, 0, 0, 0)) / DAY);

/* ------------------------------------------------------------------ số lẻ: lượng tính bằng phần nghìn (milli) */
const M = q => Math.round(Number(q) * 1000);
const q3 = m => (m / 1000).toFixed(3);
const money = v => Math.round(v);

/* ================================================================== 1. kiểm tra CSDL */
log(`CSDL: ${DB}`);
const ver = query("SELECT MAX(CAST(version AS DECIMAL(10,2))) FROM flyway_schema_history WHERE success = 1")[0][0];
if (Number(ver) < 37) die(`CSDL ${DB} mới ở bản ${ver}. Chạy backend một lần để cập nhật CSDL (tới bản 37) rồi nạp lại.`);

async function confirm(q) {
  if (YES) return true;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await new Promise(res => rl.question(q, res)); rl.close();
  return /^(c|co|có|y|yes)$/i.test(a.trim());
}

if (!ONLY_WRITE && DB === 'rms_db') {
  const dir = path.join(ROOT, 'backend', 'backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `rms_db_truoc_nap_mau_${ds(NOW)}_${p2(NOW.getHours())}${p2(NOW.getMinutes())}.sql`);
  log(`Đang sao lưu rms_db → ${path.relative(ROOT, file)}`);
  const r = spawnSync(DUMP, [...conn(), '--single-transaction', '--routines', '--triggers', '--result-file=' + file, DB], { env: MYENV, encoding: 'utf8' });
  if (r.status !== 0) die('Sao lưu thất bại: ' + (r.stderr || '').trim());
  log('Sao lưu xong. Nạp sẽ XÓA đơn, hóa đơn, đặt bàn, ca làm, chấm công, lương, phiếu kho, công nợ, thông báo đang có trong rms_db.');
  if (!(await confirm('Nạp dữ liệu mẫu 2 tháng vào rms_db? (gõ "có" để tiếp tục): '))) { log('Đã dừng, chưa đổi gì.'); process.exit(0); }
}

/* ================================================================== 2. bổ sung nguyên liệu / công thức còn thiếu */
{
  const esc = s => s == null ? 'NULL' : `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const have = new Set(query('SELECT code FROM ingredients').map(r => r[0]));
  const lines = ['SET NAMES utf8mb4;', 'SET @rms_restore = 1;'];
  const missing = REF.ing.filter(i => !have.has(i.code));
  for (const i of missing) {
    lines.push(`INSERT INTO ingredients (code, name, group_key, unit, min_level, kitchen_min, is_active, note) VALUES (${esc(i.code)}, ${esc(i.name)}, ${esc(i.group)}, ${esc(i.unit)}, ${i.min}, ${i.kmin ?? 'NULL'}, ${i.active}, ${esc(i.note)});`);
  }
  for (const s of REF.si) {
    lines.push(`INSERT INTO supplier_ingredients (supplier_id, ingredient_id, purchase_unit, factor, price, min_order, effective_from, is_active)
SELECT s.id, i.id, ${esc(s.unit)}, ${s.factor}, ${s.price}, ${s.minOrder ?? 'NULL'}, ${esc(s.from)}, ${s.active} FROM suppliers s JOIN ingredients i ON i.code = ${esc(s.ing)}
WHERE s.code = ${esc(s.sup)} AND NOT EXISTS (SELECT 1 FROM supplier_ingredients x WHERE x.supplier_id = s.id AND x.ingredient_id = i.id);`);
  }
  for (const r of REF.recipe) {
    lines.push(`INSERT INTO dish_ingredients (dish_id, ingredient_id, quantity) SELECT d.id, i.id, ${r.qty} FROM dishes d JOIN ingredients i ON i.code = ${esc(r.ing)}
WHERE d.code = ${esc(r.dish)} AND NOT EXISTS (SELECT 1 FROM dish_ingredients x WHERE x.dish_id = d.id AND x.ingredient_id = i.id);`);
  }
  lines.push(`INSERT INTO doc_sequences (seq_key, last_no) SELECT 'NL', MAX(CAST(SUBSTRING(code, 3) AS UNSIGNED)) FROM ingredients WHERE code REGEXP '^NL[0-9]+$' ON DUPLICATE KEY UPDATE last_no = GREATEST(last_no, VALUES(last_no));`);
  lines.push('SET @rms_restore = NULL;');
  if (!ONLY_WRITE) {
    const f = path.join(os.tmpdir(), `rms-bo-sung-${process.pid}.sql`);
    fs.writeFileSync(f, lines.join('\n'));
    runFile(f); fs.unlinkSync(f);
    if (missing.length) log(`Đã bổ sung ${missing.length} nguyên liệu còn thiếu (kèm giá nhà cung cấp, công thức).`);
  }
}

/* ================================================================== 3. đọc dữ liệu gốc */
const dishes = json(`SELECT JSON_OBJECT('id', d.id, 'code', d.code, 'name', d.name, 'price', d.price, 'cat', c.name, 'status', d.status) FROM dishes d JOIN dish_categories c ON c.id = d.category_id WHERE d.code REGEXP '^MA0[0-9]{2}$'`);
const dishBy = Object.fromEntries(dishes.map(d => [d.code, { ...d, price: Number(d.price) }]));
const ings = json(`SELECT JSON_OBJECT('id', id, 'code', code, 'name', name, 'group', group_key, 'unit', unit, 'min', min_level, 'kmin', kitchen_min, 'active', is_active, 'avg', avg_cost) FROM ingredients`);
const ingById = Object.fromEntries(ings.map(i => [i.id, { ...i, min: M(i.min), kmin: i.kmin == null ? null : M(i.kmin) }]));
const recipes = {};
for (const [dishId, ingId, qty] of query('SELECT dish_id, ingredient_id, quantity FROM dish_ingredients ORDER BY dish_id, ingredient_id')) {
  (recipes[dishId] ??= []).push({ ing: Number(ingId), q: M(qty) });
}
const users = Object.fromEntries(json(`SELECT JSON_OBJECT('id', u.id, 'u', u.username, 'name', u.full_name, 'role', r.code, 'status', u.status, 'rate', u.hourly_rate, 'base', u.base_salary, 'roleName', r.name) FROM users u JOIN roles r ON r.id = u.role_id WHERE u.deleted_at IS NULL`).map(u => [u.u, u]));
const U = name => { const u = users[name]; if (!u) die(`Thiếu tài khoản ${name}`); return u.id; };
const tables = json(`SELECT JSON_OBJECT('id', t.id, 'code', t.code, 'seats', t.seats, 'area', a.name, 'areaId', a.id) FROM dining_tables t JOIN areas a ON a.id = t.area_id WHERE t.status <> 'inactive' ORDER BY t.seats, t.code`);
const suppliers = Object.fromEntries(json(`SELECT JSON_OBJECT('id', id, 'code', code, 'name', name, 'active', is_active, 'pay', payment_method) FROM suppliers`).map(s => [s.id, s]));
const links = json(`SELECT JSON_OBJECT('sup', supplier_id, 'ing', ingredient_id, 'unit', purchase_unit, 'factor', factor, 'price', price, 'minOrder', min_order, 'active', is_active) FROM supplier_ingredients`)
  .map(l => ({ ...l, factor: Number(l.factor), price: Number(l.price), minOrder: l.minOrder == null ? null : Number(l.minOrder) }));
const shifts = Object.fromEntries(json(`SELECT JSON_OBJECT('id', id, 'name', name, 'start', start_time, 'end', end_time) FROM shifts`).map(s => [s.name, s]));
const combos = Object.fromEntries(json(`SELECT JSON_OBJECT('id', c.id, 'name', c.name, 'price', c.price, 'items', (SELECT JSON_ARRAYAGG(JSON_OBJECT('dish', ci.dish_id, 'qty', ci.quantity)) FROM combo_items ci WHERE ci.combo_id = c.id)) FROM combos c WHERE c.is_active = 1`).map(c => [c.name, { ...c, price: Number(c.price) }]));
const hours = Object.fromEntries(query('SELECT day_of_week, is_open, open_time, close_time FROM opening_hours').map(([d, o, a, b]) => [d, { open: o === '1', from: a, to: b }]));

/* ================================================================== 4. lịch nhân viên */
const SH = n => { const s = shifts[n]; if (!s) die(`Thiếu ca ${n}`); return s; };
const hm = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const AREA = name => tables.find(t => t.area === name)?.areaId ?? null;
// người, ca, lệch ngày nghỉ, khu (phục vụ), làm tới (số ngày trước hôm nay; null = vẫn làm)
const ROSTER = [
  ['linh.tran', ['Ca sáng'], 0], ['khoa.le', ['Ca chiều'], 1], ['trang.phan', ['Ca chiều'], 6, null, TODAY.getDay() === 0 ? 7 : TODAY.getDay()],
  ['hung.pham', ['Ca sáng'], 2], ['mai.vo', ['Ca chiều'], 3], ['son.dang', ['Ca tối'], 4], ['duc.huynh', ['Ca gãy', 'Ca tối'], 5],
  ['thao.bui', ['Ca sáng'], 6], ['hoa.dinh', ['Ca chiều'], 0],
  ['nam.hoang', ['Ca gãy', 'Ca tối'], 1, 'Sảnh chính'], ['vy.ngo', ['Ca sáng'], 2, 'Sảnh chính'], ['phuc.do', ['Ca chiều'], 3, 'Khu gia đình'],
  ['quynh.ly', ['Ca tối'], 4, 'Sân vườn'], ['binh.vu', ['Ca gãy'], 5, 'Phòng VIP'], ['an.truong', ['Ca chiều'], 2, 'Sảnh chính', 45],
].filter(r => users[r[0]]);
const assignments = []; // {id, shift, user, date, area, start, end}
{
  const last = new Date(TODAY.getTime() + 13 * DAY);
  let id = 0;
  for (let d = new Date(START); d <= last; d = new Date(d.getTime() + DAY)) {
    d.setHours(0, 0, 0, 0);
    const k = Math.round((d - START) / DAY);
    for (const [u, sh, off, area, until] of ROSTER) {
      if (until != null && daysAgo(d) < until) continue;
      if ((k + off) % 7 === 6) continue;
      for (const n of sh) {
        const s = SH(n);
        assignments.push({ id: ++id, shift: s.id, user: U(u), username: u, date: new Date(d), area: area ? AREA(area) : null,
          start: addMin(d, hm(s.start)), end: addMin(d, hm(s.end)) });
      }
    }
  }
}
const onShift = (role, at) => assignments.filter(a => users[a.username].role === role && a.start <= at && a.end > at);
function waiterFor(areaId, at) {
  const w = onShift('waiter', at);
  return (w.find(a => a.area === areaId) ?? w[0])?.user ?? U('nam.hoang');
}
const whoWarehouse = at => (onShift('warehouse', at)[0] ?? { user: U('thao.bui') }).user;

/* ================================================================== 5. món & giỏ hàng */
const CAT_W = {
  lunch: { 'Món nước': 30, 'Cơm, mì & burger': 26, 'Bò nướng & áp chảo': 22, 'Bít tết Úc': 20, 'Lẩu bò': 4 },
  dinner: { 'Bít tết Úc': 50, 'Bò nướng & áp chảo': 27, 'Món nước': 6, 'Cơm, mì & burger': 7, 'Lẩu bò': 15 },
};
const DISH_W = {
  MA022: 3.6, MA023: 2.2, MA024: 1.2, MA025: 0.8,
  MA026: 2.5, MA029: 2, MA027: 1.2, MA028: 1, MA030: 0.9,
  MA008: 3, MA006: 2.6, MA007: 1.6, MA012: 2.2, MA009: 0.9, MA010: 1.1,
  MA013: 3, MA015: 1.5, MA016: 1, MA017: 0.9, MA014: 1.4,
  MA018: 3, MA019: 1.8, MA020: 1, MA021: 0.6,
  MA001: 1.6, MA002: 1.4, MA003: 1.1, MA004: 1.5, MA005: 1.2,
  MA031: 1.6, MA032: 1.2, MA033: 1,
};
const inCat = cat => dishes.filter(d => d.cat === cat && d.status === 'selling').map(d => dishBy[d.code]);
const STEAK_NOTES = ['Chín vừa (medium)', 'Chín tái vừa (medium rare)', 'Chín kỹ (well done)', null, null, 'Sốt tiêu đen', 'Sốt nấm', null];
let dayDishNoise = {};

/** Kiểm tra / trừ tồn bếp cho 1 phần món (null = món không có công thức). */
const stock = {}; // ingId -> {total, kitchen, avg(cost per unit)}
const pend = {}; // phần đã chọn trong đơn đang lập, chưa ghi sổ
function canMake(dishId, qty) {
  for (const u of recipes[dishId] ?? []) if ((stock[u.ing]?.kitchen ?? 0) - (pend[u.ing] ?? 0) < u.q * qty) return false;
  return true;
}
function consume(dishId, qty) { for (const u of recipes[dishId] ?? []) pend[u.ing] = (pend[u.ing] ?? 0) + u.q * qty; }

function chooseIn(cat, avoid = new Set()) {
  const list = inCat(cat).filter(d => !avoid.has(d.code) && d.code !== 'MA011');
  if (!list.length) return null;
  return wpick(list, d => (DISH_W[d.code] ?? 1) * (dayDishNoise[d.code] ?? 1));
}

/** Giỏ món của một bàn → danh sách { dish, qty, batch, note, set? } (chưa kiểm kho). */
function basket(guests, meal, weekday, seatMin) {
  const out = [];
  const add = (code, qty = 1, batch = 1, note = null) => { const d = typeof code === 'string' ? dishBy[code] : code; if (d) out.push({ dish: d, qty, batch, note }); };
  const sets = [];
  let mainsLeft = guests;
  // Set trưa văn phòng: thứ 2–6, 10:30–14:00
  if (meal === 'lunch' && weekday >= 1 && weekday <= 5 && seatMin >= 630 && seatMin <= 830 && combos['Set Bữa trưa văn phòng']) {
    for (let g = 0; g < guests; g++) if (chance(0.11)) { sets.push('Set Bữa trưa văn phòng'); mainsLeft--; }
  }
  if (meal === 'dinner') {
    if (guests === 2 && chance(0.13) && combos['Set Steak cho 2 người']) { sets.push('Set Steak cho 2 người'); mainsLeft -= 2; }
    else if (guests >= 4 && chance(0.12) && combos['Set Lẩu nhóm 4 người']) { sets.push('Set Lẩu nhóm 4 người'); mainsLeft -= 4; }
    else if (guests >= 3 && chance(0.06) && combos['Set Tomahawk chia sẻ']) { sets.push('Set Tomahawk chia sẻ'); mainsLeft -= 3; }
    else if (guests >= 3 && chance(0.05)) { add('MA011'); mainsLeft -= 2; }
  }
  mainsLeft = Math.max(0, mainsLeft);
  // Lẩu dùng chung
  if (mainsLeft >= 2 && chance(meal === 'dinner' ? 0.28 : 0.06)) {
    const n = Math.max(1, Math.round(mainsLeft / 3.5));
    for (let i = 0; i < n; i++) add(chooseIn('Lẩu bò'));
    if (chance(0.55)) add('MA054', ri(1, n + 1));
    if (chance(0.45)) add('MA055', 1);
    if (chance(0.35)) add('MA056', ri(1, 2));
    mainsLeft = Math.max(0, mainsLeft - n * 3);
  }
  const lunchCats = Object.fromEntries(Object.entries(CAT_W[meal]).filter(([c]) => c !== 'Lẩu bò'));
  let steaks = 0;
  for (let g = 0; g < mainsLeft; g++) {
    const cat = wkey(lunchCats);
    const d = chooseIn(cat);
    if (!d) continue;
    const note = cat === 'Bít tết Úc' ? pick(STEAK_NOTES) : null;
    if (cat === 'Bít tết Úc') steaks++;
    add(d, 1, 1, note);
  }
  // Gọi thêm kèm bít tết
  for (let i = 0; i < steaks; i++) {
    if (chance(0.5)) add(pick(['MA051', 'MA052', 'MA053']));
    if (chance(0.35)) add(pick(['MA048', 'MA049', 'MA050']));
  }
  // Khai vị
  const apps = Math.floor(guests / 2 + (chance(0.5) ? 0.5 : 0));
  for (let i = 0; i < apps; i++) if (chance(meal === 'dinner' ? 0.72 : 0.3)) add(chooseIn('Khai vị'));
  // Đồ uống
  for (let g = 0; g < guests; g++) {
    if (!chance(0.88)) continue;
    const kind = wkey(meal === 'dinner'
      ? { beer: 38, soft: 22, tea: 9, juice: 8, water: 6, wine: steaks ? 17 : 5 }
      : { beer: 8, soft: 36, tea: 18, juice: 16, water: 16, wine: 2 });
    if (kind === 'beer') add(chance(0.65) ? 'MA036' : 'MA035', meal === 'dinner' && chance(0.4) ? 2 : 1);
    else if (kind === 'soft') add(pick(['MA042', 'MA042', 'MA043', 'MA044', 'MA045', 'MA046', 'MA047']), 1);
    else if (kind === 'tea') add('MA037', 1);
    else if (kind === 'juice') add('MA038', 1);
    else if (kind === 'water') add('MA041', 1);
    else add('MA034', ri(1, 2));
  }
  if (meal === 'dinner' && guests >= 3 && chance(0.15)) add('MA040');
  // Tráng miệng + gọi thêm lượt 2
  for (let g = 0; g < guests; g++) if (chance(meal === 'dinner' ? 0.14 : 0.08)) add(chooseIn('Tráng miệng'), 1, 2);
  if (chance(0.3)) add(pick(['MA036', 'MA042', 'MA037']), ri(1, 2), 2);
  return { items: out, sets };
}

/* ================================================================== 6. lượng khách mỗi ngày */
const C = P.chon;
const rainOf = d => P.do_duoc.thoi_tiet_mua_mm_2025_theo_ngay[`${p2(d.getMonth() + 1)}-${p2(d.getDate())}`] ?? 0;
function tablesForDay(d) {
  const w = d.getDay();
  let f = C.he_so_thu_0CN_6T7[w];
  const rain = rainOf(d);
  if (rain >= 20) f *= C.mua_20mm; else if (rain >= 5) f *= C.mua_5mm;
  f *= C.ngay_le[`${p2(d.getMonth() + 1)}-${p2(d.getDate())}`] ?? 1;
  f *= Math.exp(gauss() * C.dao_dong);
  return Math.max(6, Math.round(C.luot_ban_goc * f));
}
function seatMinute(d) {
  const h = hours[String(d.getDay())] ?? { from: '10:00', to: '22:00' };
  const open = hm(h.from), close = hm(h.to);
  for (let tries = 0; tries < 50; tries++) {
    const hr = Number(wkey(C.ti_le_gio_mo_ban));
    const m = hr * 60 + ri(0, 59);
    if (m >= open && m <= close - 60) return m;
  }
  return open + 120;
}
const partySize = () => Number(wkey(C.co_nhom));

/* ================================================================== 7. mô phỏng */
const out = {
  orders: [], items: [], sets: [], invoices: [], payments: [], requests: [], reservations: [],
  pos: [], poItems: [], poEvents: [], receipts: [], rItems: [], issues: [], iItems: [], stocktakes: [], sItems: [], sEvents: [],
  spay: [], txns: [], notes: [], noteRcpt: [], att: [], periods: [], payrolls: [],
};
const seq = {}; // seq_key -> last
const nextCode = (prefix, d, width = 3) => { const k = prefix + yymm(d); seq[k] = (seq[k] ?? 0) + 1; return `${k}-${String(seq[k]).padStart(width, '0')}`; };
const ids = {};
const nid = t => (ids[t] = (ids[t] ?? 0) + 1);

function txn(ing, type, move, qty, kitchen, at, by, extra = {}) {
  const s = stock[ing];
  if (s.total + qty < 0 || s.kitchen + kitchen < 0 || (s.total + qty) - (s.kitchen + kitchen) < 0) {
    throw new Error(`Tồn âm ${ingById[ing].code} ${move} ${dt(at)} total=${s.total} kitchen=${s.kitchen} qty=${qty} k=${kitchen}`);
  }
  s.total += qty; s.kitchen += kitchen;
  out.txns.push({ id: nid('txn'), ing, type, move, qty, kitchen, at, by, cost: extra.cost ?? s.avg, ...extra });
  alertCheck(ing, at);
}

/* ---------- cảnh báo tồn (như StockLedger.checkAlert), chỉ ghi thông báo 10 ngày gần nhất */
const alertLevel = {}; const kAlert = {};
const roleUsers = role => Object.values(users).filter(u => u.role === role && u.status === 'active').map(u => u.id);
function notify(type, title, content, refTable, refId, at, roles, userIds = []) {
  if (daysAgo(at) > 10 || at > NOW) return;
  const id = nid('note');
  out.notes.push({ id, type, title, content, refTable, refId, at });
  const rc = new Set([...roles.flatMap(roleUsers), ...userIds]);
  for (const u of rc) out.noteRcpt.push({ id, user: u, read: daysAgo(at) >= 2 || (NOW - at) > 20 * 3600000, at });
}
function alertCheck(ing, at) {
  const g = ingById[ing], s = stock[ing];
  const level = s.total <= 0 ? 'out' : s.total <= g.min ? 'low' : 'ok';
  const prev = alertLevel[ing] ?? 'ok';
  if (level !== prev) {
    alertLevel[ing] = level;
    if (g.active) {
      if (level === 'out') notify('inventory', `${g.name} đã hết hàng`, `Tồn kho về 0 ${g.unit} (tối thiểu ${fmtQ(g.min)} ${g.unit}). Cần lập phiếu mua.`, 'ingredients', ing, at, ['warehouse', 'manager']);
      else if (level === 'low' && prev === 'ok') notify('inventory', `${g.name} sắp hết`, `Tồn ${fmtQ(s.total)} ${g.unit}, không quá mức tối thiểu ${fmtQ(g.min)} ${g.unit}.`, 'ingredients', ing, at, ['warehouse', 'manager']);
    }
  }
  const kl = g.kmin == null ? 'ok' : s.kitchen <= 0 ? 'out' : s.kitchen <= g.kmin ? 'low' : 'ok';
  kAlert[ing] = kl;
}
const fmtQ = m => { const v = m / 1000; return Number.isInteger(v) ? String(v) : v.toFixed(3).replace(/0+$/, '').replace('.', ','); };

/* ---------- dự kiến dùng mỗi ngày: chạy thử nhu cầu (không kiểm kho) */
const usage = {}; // ingId -> milli / ngày trung bình
{
  const saveSeed = seed;
  let total = {};
  const sampleDays = 28;
  for (let i = 0; i < sampleDays; i++) {
    const d = new Date(TODAY.getTime() - (i + 1) * DAY);
    const n = tablesForDay(d);
    for (let t = 0; t < n; t++) {
      const sm = seatMinute(d);
      const b = basket(partySize(), sm < 900 ? 'lunch' : 'dinner', d.getDay(), sm);
      const lines = [...b.items];
      for (const s of b.sets) for (const it of combos[s].items) lines.push({ dish: { id: it.dish }, qty: it.qty });
      for (const l of lines) for (const u of recipes[l.dish.id] ?? []) total[u.ing] = (total[u.ing] ?? 0) + u.q * l.qty;
    }
  }
  for (const k in total) usage[k] = total[k] / sampleDays;
  seed = saveSeed;
}

/* ---------- giá mua: liên kết nhà cung cấp rẻ nhất còn dùng */
const STOP_DAY = new Date(TODAY.getTime() - 20 * DAY); // nhà cung cấp đang ngừng (vd. Phương Nam – T-bone) ngừng từ đây
function linkFor(ing, at) {
  const ok = links.filter(l => l.ing === ing && l.active && (suppliers[l.sup].active || at < STOP_DAY));
  return ok.sort((a, b) => a.price / a.factor - b.price / b.factor)[0] ?? null;
}
const unitCost = ing => { const l = links.filter(x => x.ing === ing).sort((a, b) => a.price / a.factor - b.price / b.factor)[0]; return l ? l.price / l.factor : Number(ingById[ing].avg ?? 10000); };
const GROUP_DAYS = { meat: 4, seafood: 3, produce: 3, dairy: 6, drink: 8, dry: 12, spice: 14, other: 10 };
const LEAD = { NCC003: 1, NCC001: 1, NCC002: 1, NCC004: 2, NCC005: 2, NCC006: 2 };
const target = ing => Math.max(ingById[ing].min * 2, (usage[ing] ?? 0) * (GROUP_DAYS[ingById[ing].group] ?? 7) + ingById[ing].min);

/* ---------- tồn đầu kỳ */
const usedIngs = new Set(Object.values(recipes).flat().map(u => u.ing));
const maxPortion = {}; // lượng lớn nhất 1 phần món cần (để bếp luôn làm được ít nhất 2 phần)
for (const list of Object.values(recipes)) for (const u of list) maxPortion[u.ing] = Math.max(maxPortion[u.ing] ?? 0, u.q);
const openingAt = dayAt(START, 7, 0);
{
  const rid = nid('receipt');
  const code = nextCode('PN', START);
  let total = 0;
  const tbone = ings.find(i => i.name.startsWith('T-bone'))?.id;
  const a5 = ings.find(i => i.name.includes('Wagyu A5'))?.id;
  for (const g of Object.values(ingById)) {
    stock[g.id] = { total: 0, kitchen: 0, avg: null };
    let q;
    if (g.id === a5) continue;
    if (!g.active) q = g.name.includes('Ba chỉ bò Mỹ') ? M(8.6) : 0;
    else if (!usedIngs.has(g.id)) q = Math.max(g.min * 2, M(2));
    else q = Math.round(target(g.id) * (0.7 + rnd() * 0.4));
    if (g.id === tbone) q = M(14);
    q = Math.round(q / 100) * 100;
    if (q <= 0) continue;
    const cost = Math.round(unitCost(g.id) * (0.97 + rnd() * 0.04));
    const amount = money(q / 1000 * cost);
    total += amount;
    out.rItems.push({ id: nid('rItem'), receipt: rid, ing: g.id, poi: null, unit: g.unit, factor: 1, qty: q, price: cost, amount, stockQty: q, stockCost: cost, prevQty: 0, prevCost: null });
    stock[g.id].avg = cost;
    txn(g.id, 'import', 'opening', q, 0, openingAt, U('thao.bui'), { cost, doc: code, receipt: rid, reason: 'Tồn đầu kỳ' });
  }
  out.receipts.push({ id: rid, code, kind: 'opening', po: null, sup: null, source: null, note: 'Tồn đầu kỳ khi bắt đầu dùng hệ thống', total, at: openingAt, by: U('thao.bui') });
}

/* ---------- kho: nhập theo phiếu mua */
const openPOs = []; // {po, lines:[{poi, ing, link, qtyP, recvP}], expected, mode}
function onOrder(ing) {
  let m = 0;
  for (const o of openPOs) for (const l of o.lines) if (l.ing === ing) m += (l.qtyP - l.recvP) * l.link.factor * 1000;
  return m;
}
function receive(o, at, part = 1) {
  const rid = nid('receipt');
  const code = nextCode('PN', at);
  const by = whoWarehouse(at);
  let total = 0;
  for (const l of o.lines) {
    let qP = l.qtyP - l.recvP;
    if (part < 1) qP = Math.max(1, Math.floor(qP * part * 10) / 10);
    if (qP <= 0) continue;
    const stockQty = Math.round(qP * l.link.factor * 1000);
    const price = l.price;
    const amount = money(qP * price);
    const stockCost = Math.round(price / l.link.factor * 100) / 100;
    const s = stock[l.ing];
    out.rItems.push({ id: nid('rItem'), receipt: rid, ing: l.ing, poi: l.poi, unit: l.link.unit, factor: l.link.factor, qty: Math.round(qP * 1000), price, amount, stockQty, stockCost, prevQty: s.total, prevCost: s.avg });
    s.avg = s.total <= 0 || s.avg == null ? stockCost : Math.round((s.total / 1000 * s.avg + stockQty / 1000 * stockCost) / ((s.total + stockQty) / 1000) * 100) / 100;
    txn(l.ing, 'import', 'po_receipt', stockQty, 0, at, by, { cost: stockCost, doc: code, receipt: rid, poi: l.poi, reason: `Nhập theo phiếu mua ${o.po.code}` });
    l.recvP = Math.round((l.recvP + qP) * 1000) / 1000;
    total += amount;
  }
  out.receipts.push({ id: rid, code, kind: 'po', po: o.po.id, sup: o.po.sup, source: null, note: part < 1 ? 'Nhà cung cấp giao thiếu, phần còn lại giao sau' : null, total, at, by });
  o.po.lastReceipt = at;
  const all = o.lines.every(l => l.recvP >= l.qtyP - 1e-9);
  o.po.receive = all ? 'received' : 'partial';
  o.po.received = (o.po.received ?? 0) + total;
}
function makePO(sup, lines, at, opts = {}) {
  const id = nid('po');
  const code = nextCode('PM', at);
  const by = opts.by ?? whoWarehouse(at);
  const lead = LEAD[suppliers[sup].code] ?? 1;
  const expected = opts.expected ?? new Date(dayAt(at, 0).getTime() + lead * DAY);
  const po = { id, code, sup, status: opts.status ?? 'ordered', receive: 'not_received', orderDate: dayAt(at, 0), orderedAt: opts.status === 'draft' ? null : at,
    orderedBy: opts.status === 'draft' ? null : by, expected, note: opts.note ?? null, by, at, late: opts.late ?? 0,
    name: opts.name ?? `Đặt hàng ${suppliers[sup].name.replace(/^(Công ty|Đại lý)\s+/i, '')} ${p2(at.getDate())}/${p2(at.getMonth() + 1)}` };
  out.pos.push(po);
  out.poEvents.push({ po: id, event: 'create', reason: null, note: null, by, at });
  if (po.status !== 'draft') out.poEvents.push({ po: id, event: 'order', reason: null, note: null, by, at: addMin(at, 2) });
  const o = { po, lines: [], mode: opts.mode ?? (chance(0.05) ? 'partial' : chance(0.11) ? 'late' : 'ok') };
  let sort = 0;
  for (const { ing, link, qtyP } of lines) {
    const poi = nid('poi');
    const price = link.price;
    out.poItems.push({ id: poi, po: id, ing, unit: link.unit, factor: link.factor, qty: Math.round(qtyP * 1000), price, sort: sort++, recv: () => o.lines.find(x => x.poi === poi).recvP });
    o.lines.push({ poi, ing, link, qtyP, recvP: 0, price });
  }
  if (po.status === 'ordered') openPOs.push(o);
  return o;
}
// Lịch giao của từng nhà cung cấp (thứ trong tuần, 0 = Chủ nhật): ngày đặt = ngày giao − thời gian giao.
const DELIVERY = { NCC001: [1, 4], NCC002: [2, 5], NCC003: [1, 2, 3, 4, 5, 6], NCC004: [3], NCC005: [6], NCC006: [2, 5] };
function daysToNext(code, fromDay) {
  const days = DELIVERY[code] ?? [1, 4];
  for (let k = 1; k <= 7; k++) if (days.includes((fromDay + k) % 7)) return k;
  return 7;
}
function reorder(at) {
  const bySup = {};
  const w = at.getDay();
  for (const ing of usedIngs) {
    const g = ingById[ing];
    if (!g.active) continue;
    const link = linkFor(ing, at);
    const use = usage[ing] ?? 0;
    const proj = stock[ing].total + onOrder(ing);
    if (!link) {
      if (!links.some(l => l.ing === ing) && proj < Math.max(g.min * 1.2, use * 2.5)) marketBuy(ing, Math.max(g.min * 2, use * 4) - proj, at);
      continue;
    }
    const code = suppliers[link.sup].code;
    const lead = LEAD[code] ?? 1;
    const deliver = (w + lead) % 7;
    const scheduled = (DELIVERY[code] ?? []).includes(deliver);
    const gap = daysToNext(code, deliver); // tới lần giao sau nữa
    const cover = use * (lead + gap + 0.5) + g.min * 0.95;
    const urgent = proj < use * (lead + 0.3) + g.min * 0.5; // sắp hết trước lần giao theo lịch → đặt gấp
    if (!(scheduled && proj < cover) && !urgent) continue;
    const need = cover * 1.15 - proj;
    if (need <= 0) continue;
    let qtyP = Math.ceil(need / 1000 / link.factor * 10) / 10;
    if (link.unit && !/kg|lít|lit/i.test(link.unit)) qtyP = Math.ceil(qtyP);
    if (link.minOrder) qtyP = Math.max(qtyP, link.minOrder);
    (bySup[link.sup] ??= []).push({ ing, link, qtyP });
  }
  for (const [sup, lines] of Object.entries(bySup)) makePO(Number(sup), lines, at);
}
const marketPending = {};
function marketBuy(ing, need, at) {
  (marketPending[dayIndex(at)] ??= []).push({ ing, need });
}
function marketReceive(day, at) {
  const list = marketPending[dayIndex(day) - 1];
  if (!list?.length) return;
  const rid = nid('receipt');
  const code = nextCode('PN', at);
  const by = whoWarehouse(at);
  let total = 0;
  for (const { ing, need } of list) {
    const q = Math.max(M(0.5), Math.ceil(need / 500) * 500);
    const cost = Math.round(unitCost(ing) * (0.95 + rnd() * 0.12));
    const amount = money(q / 1000 * cost);
    const s = stock[ing];
    out.rItems.push({ id: nid('rItem'), receipt: rid, ing, poi: null, unit: ingById[ing].unit, factor: 1, qty: q, price: cost, amount, stockQty: q, stockCost: cost, prevQty: s.total, prevCost: s.avg });
    s.avg = s.total <= 0 || s.avg == null ? cost : Math.round((s.total / 1000 * s.avg + q / 1000 * cost) / ((s.total + q) / 1000) * 100) / 100;
    txn(ing, 'import', 'direct_receipt', q, 0, at, by, { cost, doc: code, receipt: rid, reason: 'Nhập không theo phiếu mua: mua ở chợ' });
    total += amount;
  }
  out.receipts.push({ id: rid, code, kind: 'direct', po: null, sup: null, source: 'Chợ đầu mối Bình Điền', note: 'Mua lẻ ở chợ (rau thơm)', total, at, by });
}

/* ---------- kho: chuyển vào bếp, hủy hàng, kiểm kê */
function transfer(at, note, factor) {
  const items = [];
  for (const ing of usedIngs) {
    const g = ingById[ing];
    if (!g.active) continue;
    const s = stock[ing];
    const want = Math.ceil((Math.max((usage[ing] ?? 0) * factor, (maxPortion[ing] ?? 0) * 2) - s.kitchen) / 10) * 10;
    const main = s.total - s.kitchen;
    const q = Math.min(want, main);
    if (q > 0) items.push({ ing, q });
  }
  if (!items.length) return;
  const id = nid('issue');
  const code = nextCode('PX', at);
  const by = whoWarehouse(at);
  let total = 0;
  for (const { ing, q } of items) {
    const cost = stock[ing].avg ?? 0;
    const value = money(q / 1000 * cost);
    total += value;
    out.iItems.push({ issue: id, ing, qty: q, cost, value });
    txn(ing, 'transfer', 'transfer_in', 0, q, at, by, { cost, doc: code, issue: id, reason: `Chuyển vào bếp: ${note}` });
  }
  out.issues.push({ id, code, reason: 'transfer', location: null, receiver: null, note, total, at, by });
}
function waste(at) {
  const cand = [...usedIngs].filter(i => ['produce', 'dairy', 'meat'].includes(ingById[i].group) && ingById[i].active && stock[i].total - stock[i].kitchen > M(1));
  if (!cand.length) return;
  const n = ri(1, 2);
  const lines = [];
  for (let k = 0; k < n; k++) {
    const ing = pick(cand);
    if (lines.some(l => l.ing === ing)) continue;
    const main = stock[ing].total - stock[ing].kitchen;
    const q = Math.max(100, Math.round(main * (0.02 + rnd() * 0.05) / 50) * 50);
    if (q < main) lines.push({ ing, q });
  }
  if (!lines.length) return;
  const reason = lines.some(l => ingById[l.ing].group === 'dairy') ? 'expired' : 'damaged';
  const id = nid('issue');
  const code = nextCode('PX', at);
  const by = whoWarehouse(at);
  let total = 0;
  const note = reason === 'expired' ? 'Quá hạn dùng' : pick(['Rau dập, héo', 'Hàng hư khi bảo quản', 'Hộp bị móp, rò rỉ', 'Thịt đổi màu, không đạt']);
  for (const { ing, q } of lines) {
    const cost = stock[ing].avg ?? 0;
    const value = money(q / 1000 * cost);
    total += value;
    out.iItems.push({ issue: id, ing, qty: q, cost, value });
    txn(ing, 'export', 'issue_waste', -q, 0, at, by, { cost, doc: code, issue: id, reason: `${reason === 'expired' ? 'Hủy hết hạn' : 'Hủy hư hỏng'} (Kho chính): ${note}` });
  }
  out.issues.push({ id, code, reason, location: 'main', receiver: null, note, total, at, by });
}
/** Nguyên liệu không còn nhà cung cấp (vd. T-bone – Phương Nam ngừng): phần lẻ không đủ 1 phần món → hủy, tồn về 0. */
function writeOffStopped(at) {
  for (const ing of usedIngs) {
    const s = stock[ing];
    if (s.total <= 0 || s.total >= (maxPortion[ing] ?? 0) || linkFor(ing, at) || !links.some(l => l.ing === ing)) continue;
    const by = whoWarehouse(at);
    for (const [loc, q] of [['kitchen', s.kitchen], ['main', s.total - s.kitchen]]) {
      if (q <= 0) continue;
      const id = nid('issue');
      const code = nextCode('PX', at);
      const cost = s.avg ?? 0;
      const value = money(q / 1000 * cost);
      const note = 'Phần lẻ không đủ một phần món, nhà cung cấp đã ngừng';
      out.iItems.push({ issue: id, ing, qty: q, cost, value });
      txn(ing, 'export', 'issue_waste', -q, loc === 'kitchen' ? -q : 0, at, by, { cost, doc: code, issue: id, reason: `Hủy hư hỏng (${loc === 'kitchen' ? 'Bếp & quầy' : 'Kho chính'}): ${note}` });
      out.issues.push({ id, code, reason: 'damaged', location: loc, receiver: null, note, total: value, at, by });
    }
  }
}
const STK_GROUPS = ['meat', 'produce', 'drink', 'dry', 'dairy', 'spice'];
let stkRound = 0;
function stocktake(at, mode) {
  const group = STK_GROUPS[stkRound++ % STK_GROUPS.length];
  const list = Object.values(ingById).filter(g => g.group === group && g.active && stock[g.id].total > 0).map(g => g.id);
  if (!list.length) return;
  const id = nid('stk');
  const code = nextCode('KK', at);
  const by = whoWarehouse(at);
  const lines = list.map(ing => {
    const book = stock[ing].total - stock[ing].kitchen;
    let actual = book;
    if (['meat', 'produce'].includes(group) && chance(0.45)) actual = Math.max(0, book - Math.round(book * (0.004 + rnd() * 0.016) / 10) * 10);
    if (group === 'drink' && chance(0.08)) actual = Math.max(0, book - 1000);
    if (mode === 'rejected' && chance(0.3)) actual = Math.max(0, Math.round(book * 0.7));
    return { ing, book, actual };
  });
  const submitted = addMin(at, ri(40, 90));
  const diff = lines.some(l => l.actual !== l.book);
  let status = mode === 'pending' ? 'pending' : mode === 'rejected' ? 'rejected' : diff ? 'approved' : 'matched';
  const approvedAt = status === 'approved' || status === 'rejected' ? dayAt(new Date(at.getTime() + DAY), 9, ri(0, 40)) : status === 'matched' ? submitted : null;
  if (approvedAt && approvedAt > NOW) status = 'pending';
  const st = { id, code, group, status, at, by, submitted, approvedAt: status === 'pending' ? null : approvedAt, reject: status === 'rejected' ? 'Đếm lại dầu ăn và nước mắm, chênh lệch quá lớn' : null };
  out.stocktakes.push(st);
  out.sEvents.push({ stk: id, event: 'create', note: null, by, at }, { stk: id, event: 'submit', note: null, by, at: submitted });
  if (status === 'matched') out.sEvents.push({ stk: id, event: 'matched', note: null, by, at: submitted });
  if (status === 'approved') out.sEvents.push({ stk: id, event: 'approve', note: null, by: U('tuan.nguyen'), at: approvedAt });
  if (status === 'rejected') out.sEvents.push({ stk: id, event: 'reject', note: st.reject, by: U('tuan.nguyen'), at: approvedAt });
  for (const l of lines) {
    const cost = stock[l.ing].avg ?? unitCost(l.ing);
    const dq = l.actual - l.book;
    const applied = status === 'approved' && dq !== 0;
    out.sItems.push({ stk: id, ing: l.ing, book: l.book, actual: l.actual, countedAt: addMin(at, ri(5, 35)), reason: dq ? (mode === 'rejected' ? 'other' : 'natural') : null,
      est: cost > 0 ? cost : null, adjCost: applied ? cost : null, adjValue: applied ? money(dq / 1000 * cost) : null });
    if (applied) txn(l.ing, 'adjust', 'stocktake', dq, 0, approvedAt, U('tuan.nguyen'), { cost, doc: code, stk: id, reason: `Kiểm kê ${code}: hao hụt tự nhiên` });
  }
  if (status === 'pending') notify('stocktake', `Phiếu kiểm kê ${code} chờ duyệt`, `Kho gửi phiếu kiểm kê ${lines.length} nguyên liệu, chờ Quản lý duyệt.`, 'stocktakes', id, submitted, ['manager']);
  if (status === 'rejected') notify('stocktake', `Phiếu kiểm kê ${code} bị từ chối: ${st.reject}`, null, 'stocktakes', id, approvedAt, [], [by]);
}

/* ---------- trả nợ nhà cung cấp */
const paid = {}; // po id -> đã trả
function payDebts(at, onlyCash = false) {
  const by = whoWarehouse(at);
  for (const po of out.pos) {
    if (po.status !== 'ordered' || !po.received) continue;
    const due = po.received - (paid[po.id] ?? 0);
    if (due <= 0) continue;
    const sup = suppliers[po.sup];
    const cash = sup.pay === 'cash';
    if (onlyCash && !cash) continue;
    if (!cash && (!po.lastReceipt || (at - po.lastReceipt) < 6 * DAY)) continue;
    if (!cash && po.receive === 'partial') continue;
    let amount = due;
    if (!cash && chance(0.08)) amount = Math.round(due / 2 / 1000) * 1000;
    paid[po.id] = (paid[po.id] ?? 0) + amount;
    out.spay.push({ id: nid('spay'), code: nextCode('TT', at), sup: po.sup, po: po.id, amount, method: cash ? 'cash' : 'transfer',
      ref: cash ? null : `FT${ds(at).replace(/-/g, '').slice(2)}${ri(10000, 99999)}`, at, note: amount < due ? 'Trả trước một nửa, phần còn lại trả kỳ sau' : null, by });
  }
}

/* ---------- đơn hàng */
const LOST = { n: 0 };
const tableBusy = {}; // table id -> [[from,to]]
function freeTable(guests, from, to, avoid = new Set()) {
  const cands = tables.filter(t => !avoid.has(t.code) && t.seats >= guests && (t.seats <= Math.max(guests * 2 + 2, 4) || guests > 8));
  for (const t of cands) {
    const b = tableBusy[t.id] ?? [];
    if (b.every(([a, z]) => z <= from || a >= to)) return t;
  }
  return null;
}
const COOK = { 'Đồ uống': [2, 5], 'Khai vị': [7, 13], 'Bít tết Úc': [15, 26], 'Bò nướng & áp chảo': [10, 18], 'Lẩu bò': [7, 12], 'Món nước': [5, 10], 'Cơm, mì & burger': [7, 13], 'Tráng miệng': [3, 6], 'Gọi thêm': [3, 8] };
const VAT = [['Công ty TNHH Giải pháp Số Sao Việt', '0312345678'], ['Công ty CP Đầu tư Hoa Sen Xanh', '0109876543'], ['Công ty TNHH Thương mại Minh Long', '0315678912'], ['Văn phòng luật Trí Tín', '0316677889']];
const NAMES_F = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Huỳnh', 'Phan', 'Trương', 'Ngô', 'Dương'];
const NAMES_M = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Hoài', 'Gia', 'Thanh', 'Quốc', 'Bảo', 'Thu', 'Đức', 'Hải'];
const NAMES_L = ['An', 'Bình', 'Châu', 'Duy', 'Giang', 'Hà', 'Khang', 'Lan', 'Long', 'My', 'Nam', 'Ngân', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Trinh', 'Tú', 'Vy', 'Yến'];
const custName = () => `${pick(NAMES_F)} ${pick(NAMES_M)} ${pick(NAMES_L)}`;
// Số điện thoại mẫu không có chữ số 1: ô tìm lịch đặt khớp cả dãy số trong SĐT, tránh trùng mã DB-1xxx.
const phone = () => '09' + Array.from({ length: 8 }, () => pick('023456789')).join('');
const resCode = () => { seq.DB = (seq.DB ?? 1000) + 1; return `DB-${seq.DB}`; };

function makeReservation(o) {
  const lead = Number(wkey(P.do_duoc.recruit_dat_truoc_may_ngay));
  let created = lead === 0 ? addMin(o.at, -ri(60, 300)) : addMin(dayAt(new Date(o.at.getTime() - lead * DAY), 0), ri(8 * 60, 22 * 60));
  if (created > NOW) created = addMin(NOW, -ri(30, 120));
  const id = nid('res');
  const r = { id, code: resCode(), name: custName(), phone: phone(), guests: o.guests, at: o.at, duration: o.guests >= 6 ? 150 : 120,
    area: o.areaId, table: o.table, note: o.note ?? null, status: o.status, source: o.source ?? (chance(0.55) ? 'website' : 'phone'), created,
    by: null, updated: o.updated ?? created };
  if (r.source === 'phone') r.by = U('khu.thu.ngan');
  out.reservations.push(r);
  if (r.source === 'website' && daysAgo(created) <= 1) notify('reservation', 'Yêu cầu đặt bàn mới', `${r.name} đặt bàn ${r.guests} khách lúc ${p2(r.at.getHours())}:${p2(r.at.getMinutes())} ${p2(r.at.getDate())}/${p2(r.at.getMonth() + 1)}`, 'reservations', id, created, ['manager']);
  return r;
}

function placeOrder(day, seat, guests, opts = {}) {
  const meal = seat.getHours() < 15 ? 'lunch' : 'dinner';
  const dwell = (meal === 'lunch' ? ri(40, 75) : ri(65, 120)) + (guests >= 6 ? 20 : 0);
  const end = addMin(seat, dwell);
  if (opts.cutoff && addMin(end, 10) > opts.cutoff) return null; // hôm nay: chỉ lấy bàn đã thanh toán xong
  const table = opts.table ?? freeTable(guests, addMin(seat, -5), addMin(end, 10), opts.avoid);
  if (!table) { LOST.n++; return null; }
  (tableBusy[table.id] ??= []).push([addMin(seat, -5), addMin(end, 10)]);
  const id = nid('order');
  const code = nextCode('DH', seat);
  const source = chance(0.7) ? 'qr' : 'staff';
  const waiter = waiterFor(table.areaId, seat);
  const o = { id, code, table: table.id, tableCode: table.code, res: opts.res ?? null, guests, status: 'completed', source,
    by: source === 'staff' ? waiter : null, at: seat, closed: null, total: 0 };
  if (opts.cancel) {
    o.status = 'cancelled'; o.closed = addMin(seat, ri(5, 15)); o.note = pick(['Khách có việc gấp, về trước khi gọi món', 'Khách đổi ý, không dùng bữa', 'Chờ lâu, khách về']);
    out.orders.push(o); return o;
  }
  const b = basket(guests, meal, seat.getDay(), seat.getHours() * 60 + seat.getMinutes());
  const lines = [];
  for (const it of b.items) {
    if (!it.dish) continue;
    let d = it.dish;
    if (!canMake(d.id, it.qty)) {
      const alt = d.cat && d.cat !== 'Đồ uống' && d.cat !== 'Gọi thêm' ? chooseIn(d.cat, new Set([d.code])) : null;
      if (!alt || !canMake(alt.id, it.qty)) continue;
      d = alt;
    }
    if (d.price >= 300000 && it.qty > 1) { for (let k = 0; k < it.qty; k++) lines.push({ dish: d, qty: 1, batch: it.batch, note: it.note }); }
    else {
      const same = d.price < 300000 && !it.note && lines.find(l => l.dish.id === d.id && l.batch === it.batch && !l.note);
      if (same) same.qty += it.qty; else lines.push({ dish: d, qty: it.qty, batch: it.batch, note: it.note });
    }
    consume(d.id, it.qty);
  }
  const setLines = [];
  for (const name of b.sets) {
    const c = combos[name];
    const snap = { ...pend };
    let ok = true;
    for (const x of c.items) { if (!canMake(x.dish, x.qty)) { ok = false; break; } consume(x.dish, x.qty); }
    if (!ok) { for (const k in pend) delete pend[k]; Object.assign(pend, snap); continue; }
    const pieces = c.items.map(x => ({ dish: Object.values(dishBy).find(d => d.id === x.dish), qty: x.qty }));
    const base = pieces.reduce((s, p) => s + p.dish.price * p.qty, 0);
    const rows = pieces.map(p => ({ dish: p.dish, qty: p.qty, unit: Math.round(p.dish.price * c.price / base) }));
    const diff = c.price - rows.reduce((s, r) => s + r.unit * r.qty, 0);
    if (diff) { const single = rows.find(r => r.qty === 1); if (single) single.unit += diff; else { rows[0].qty--; rows.push({ dish: rows[0].dish, qty: 1, unit: rows[0].unit + diff }); } }
    const sid = nid('set');
    out.sets.push({ id: sid, order: id, combo: c.id, name: c.name, price: c.price, at: addMin(seat, ri(3, 7)) });
    for (const r of rows) { setLines.push({ dish: r.dish, qty: r.qty, unit: r.unit, batch: 1, set: sid }); }
  }
  for (const k in pend) delete pend[k];
  const all = [...lines.map(l => ({ ...l, unit: l.dish.price })), ...setLines];
  if (!all.length) { o.status = 'cancelled'; o.closed = addMin(seat, 10); o.note = 'Món khách chọn đã hết, khách về'; out.orders.push(o); return o; }
  const batch2 = addMin(seat, ri(28, Math.max(30, dwell - 15)));
  for (const l of all) {
    const created = l.batch === 2 ? batch2 : addMin(seat, ri(3, 8));
    const confirmed = source === 'qr' ? addMin(created, ri(1, 4)) : null;
    const sent = confirmed ?? created;
    const started = addMin(sent, ri(1, 6));
    const [a, z] = COOK[l.dish.cat] ?? [5, 10];
    const done = addMin(started, ri(a, z));
    const served = addMin(done, ri(1, 4));
    const iid = nid('item');
    const it = { id: iid, order: id, set: l.set ?? null, batch: l.batch, dish: l.dish.id, name: l.dish.name, unit: l.unit, qty: l.qty, note: l.note ?? null,
      status: 'served', via: source === 'qr' ? 'customer' : 'staff', confirmedBy: confirmed ? waiter : null, confirmedAt: confirmed,
      kitchen: U('khu.bep'), started, done, served, servedBy: waiterFor(table.areaId, served), created };
    out.items.push(it);
    o.total += l.unit * l.qty;
    for (const u of recipes[l.dish.id] ?? []) {
      txn(u.ing, 'export', 'sale', -u.q * l.qty, -u.q * l.qty, sent, it.confirmedBy ?? o.by ?? waiter,
        { doc: code, oi: iid, reason: `Bán món ${l.dish.name} × ${l.qty} – bàn ${table.code}` });
    }
  }
  // khách tự hủy 1 món chưa xác nhận (không trừ kho)
  if (source === 'qr' && chance(0.03)) {
    const d = dishBy[pick(['MA042', 'MA036', 'MA031', 'MA004'])];
    out.items.push({ id: nid('item'), order: id, set: null, batch: 1, dish: d.id, name: d.name, unit: d.price, qty: 1, note: null, status: 'cancelled', via: 'customer',
      created: addMin(seat, 4), cancelSource: 'customer', cancelReason: 'Khách đổi ý', cancelledAt: addMin(seat, 6) });
  }
  // hóa đơn + thanh toán
  const invAt = addMin(end, -ri(4, 8));
  const paidAt = addMin(invAt, ri(2, 6));
  o.closed = paidAt;
  const inv = { id: nid('inv'), code: nextCode('HD', invAt), order: id, total: o.total, at: invAt, paid: paidAt, cashier: U('khu.thu.ngan') };
  if (chance(0.04)) { const v = pick(VAT); inv.vatName = v[0]; inv.vatTax = v[1]; }
  out.invoices.push(inv);
  const method = wkey({ cash: 33, card: 22, transfer: 45 });
  const ref = m => m === 'card' ? `POS${ri(100000, 999999)}` : `FT${ds(paidAt).replace(/-/g, '').slice(2)}${ri(10000, 99999)}`;
  if (chance(0.06) && o.total > 400000) {
    const cashPart = Math.round(o.total * (0.3 + rnd() * 0.3) / 10000) * 10000;
    out.payments.push({ inv: inv.id, method: 'cash', amount: cashPart, given: cashPart, ref: null, at: paidAt });
    out.payments.push({ inv: inv.id, method: 'transfer', amount: o.total - cashPart, given: null, ref: ref('transfer'), at: paidAt });
  } else {
    const given = method === 'cash' ? Math.ceil(o.total / pick([50000, 100000, 500000])) * pick([50000, 100000, 500000]) : null;
    out.payments.push({ inv: inv.id, method, amount: o.total, given: method === 'cash' ? Math.max(given, o.total) : null, ref: method === 'cash' ? null : ref(method), at: paidAt });
  }
  if (chance(1 / 6)) out.requests.push({ table: table.id, order: id, type: 'payment', method, status: 'done', at: addMin(invAt, -ri(2, 6)), done: paidAt });
  out.orders.push(o);
  return o;
}

/* ---------- chạy từng ngày */
let rejectedDone = false;
for (const day of DAYS) {
  const isToday = sameDay(day, TODAY);
  dayDishNoise = Object.fromEntries(Object.keys(DISH_W).map(k => [k, Math.exp(gauss() * 0.25)]));
  const di = dayIndex(day);
  const w = day.getDay();
  const ago = daysAgo(day);
  const events = [];
  const ev = (at, fn) => { if (!isToday || at <= NOW) events.push({ at, fn }); };
  // Kho: nhận hàng phiếu mua tới hạn
  for (const o of [...openPOs]) {
    if (o.mode === 'stuck') continue;
    const exp = dayAt(o.po.expected, 0);
    if (exp > day) continue;
    const late = o.mode === 'late' && sameDay(exp, day);
    if (late) continue;
    ev(dayAt(day, 10, ri(0, 50)), () => {
      if (o.mode === 'partial' && o.po.receive === 'not_received') { receive(o, dayAt(day, 10, ri(0, 50)), 0.6 + rnd() * 0.25); o.mode = 'rest'; o.restDay = di + 2; return; }
      if (o.mode === 'rest') {
        if (di < o.restDay) return;
        if (chance(0.5)) receive(o, dayAt(day, 10, ri(0, 50)));
        else { o.po.receive = 'closed'; out.poEvents.push({ po: o.po.id, event: 'close', reason: 'supplier_short', note: 'Nhà cung cấp không giao đủ, kết thúc nhận', by: whoWarehouse(day), at: dayAt(day, 11) }); }
        openPOs.splice(openPOs.indexOf(o), 1); return;
      }
      receive(o, dayAt(day, 10, ri(0, 50)));
      openPOs.splice(openPOs.indexOf(o), 1);
    });
  }
  ev(dayAt(day, 9, ri(0, 30)), () => marketReceive(day, dayAt(day, 9, 30)));
  const busy = C.he_so_thu_0CN_6T7[w];
  ev(dayAt(day, 8, 40), () => transfer(dayAt(day, 8, 40), 'Chuyển đầu ca', 1.35 * busy));
  ev(dayAt(day, 16, 0), () => transfer(dayAt(day, 16, 0), 'Chuyển bổ sung ca tối', 0.9 * busy));
  ev(dayAt(day, 9, 45), () => reorder(dayAt(day, 9, 45)));
  ev(dayAt(day, 22, 30), () => writeOffStopped(dayAt(day, 22, 30)));
  if ((w === 2 || w === 5) && chance(0.8)) ev(dayAt(day, 14, ri(0, 50)), () => waste(dayAt(day, 14, 20)));
  if (w === 1) {
    const mode = ago <= 6 ? 'pending' : !rejectedDone && ago >= 7 && ago <= 14 ? 'rejected' : 'normal';
    if (mode === 'rejected') rejectedDone = true;
    ev(dayAt(day, 14, 30), () => stocktake(dayAt(day, 14, 30), mode));
  }
  if (w === 5) ev(dayAt(day, 15, 0), () => payDebts(dayAt(day, 15, 0)));
  ev(dayAt(day, 11, 0), () => payDebts(dayAt(day, 11, 0), true));

  // Phiếu mua minh họa: đặt trùng rồi hủy (19 ngày trước), trễ hạn (đặt 4 ngày trước), nháp (hôm nay)
  const drink = links.find(l => suppliers[l.sup].code === 'NCC004' && l.active);
  const spice = links.find(l => suppliers[l.sup].code === 'NCC005' && l.active && ingById[l.ing].active);
  if (ago === 19 && drink) ev(dayAt(day, 9, 55), () => {
    const at = dayAt(day, 9, 55);
    const c = makePO(drink.sup, links.filter(l => l.sup === drink.sup && l.active).slice(0, 2).map(l => ({ ing: l.ing, link: l, qtyP: 12 })), at, { name: 'Đặt nước ngọt (đặt trùng)' });
    c.po.status = 'cancelled'; openPOs.splice(openPOs.indexOf(c), 1);
    out.poEvents.push({ po: c.po.id, event: 'cancel', reason: 'duplicate', note: 'Lập trùng với phiếu đã đặt sáng nay', by: c.po.by, at: addMin(at, 25) });
  });
  if (ago === 4 && spice) ev(dayAt(day, 9, 50), () => {
    const o = makePO(spice.sup, links.filter(l => l.sup === spice.sup && l.active).slice(0, 3).map(l => ({ ing: l.ing, link: l, qtyP: Math.max(l.minOrder ?? 1, 2) })), dayAt(day, 9, 50),
      { expected: new Date(TODAY.getTime() - 2 * DAY), mode: 'stuck', late: 1, note: 'Gia vị dùng cho tuần sau' });
    notify('purchase', `Phiếu mua ${o.po.code} trễ hạn`, `${suppliers[spice.sup].name} chưa giao hàng, hẹn giao ${p2(o.po.expected.getDate())}/${p2(o.po.expected.getMonth() + 1)}.`, 'purchase_orders', o.po.id, dayAt(new Date(TODAY.getTime() - DAY), 8, 0), ['warehouse']);
  });
  if (ago === 0 && drink) ev(dayAt(day, 8, 50), () => makePO(drink.sup, links.filter(l => l.sup === drink.sup && l.active).slice(0, 4).map(l => ({ ing: l.ing, link: l, qtyP: Math.max(l.minOrder ?? 1, 6) })),
    dayAt(day, 8, 50), { status: 'draft', by: U('hoa.dinh'), name: 'Nháp – đặt bia, nước ngọt cuối tuần', note: 'Chờ chốt số lượng với quản lý' }));
  // Khách
  const n = tablesForDay(day);
  const seats = [];
  for (let k = 0; k < n; k++) seats.push(seatMinute(day));
  seats.sort((a, b) => a - b);
  for (const m of seats) {
    const at = addSec(addMin(day, m), ri(0, 59));
    const guests = partySize();
    const meal = m < 900 ? 'lunch' : 'dinner';
    const dwellMax = (meal === 'lunch' ? 75 : 120) + 20;
    if (isToday && addMin(at, 50) > NOW) continue; // hôm nay chỉ lấy bàn đã xong (lọc kỹ trong placeOrder)
    ev(at, () => {
      const reserved = chance(C.ti_le_ban_dat_truoc);
      const cancel = chance(C.ti_le_don_huy);
      const o = placeOrder(day, at, guests, { cancel, avoid: isToday ? new Set(['T03', 'VIP01', 'SV01']) : undefined, cutoff: isToday ? NOW : null });
      if (o && reserved && !cancel) {
        const t = tables.find(x => x.id === o.table);
        const r = makeReservation({ at: new Date(Math.round(at / 900000) * 900000), guests, areaId: t.areaId, table: t.id, status: 'completed', updated: o.closed });
        o.res = r.id;
      }
    });
  }
  // Lịch đặt bị hủy / không đến
  const extra = Math.round(n * C.ti_le_ban_dat_truoc * (C.ti_le_huy_dat + C.ti_le_khong_den) / (1 - C.ti_le_huy_dat - C.ti_le_khong_den) * (0.6 + rnd() * 0.8));
  for (let k = 0; k < extra; k++) {
    const m = Math.round(seatMinute(day) / 15) * 15;
    const at = addMin(day, m);
    if (isToday && at > NOW) continue;
    const t = pick(tables);
    const status = chance(C.ti_le_huy_dat / (C.ti_le_huy_dat + C.ti_le_khong_den)) ? 'cancelled' : 'no_show';
    ev(at, () => makeReservation({ at, guests: Math.min(t.seats, partySize()), areaId: t.areaId, table: status === 'no_show' ? t.id : null, status,
      note: status === 'cancelled' ? pick(['Khách báo bận, hủy lịch', 'Đổi sang ngày khác', null]) : null, updated: status === 'cancelled' ? addMin(at, -ri(120, 1440)) : addMin(at, 30) }));
  }
  events.sort((a, b) => a.at - b.at);
  for (const e of events) e.fn();
}

/* ---------- hôm nay: 3 bàn đang có khách (như bản mẫu cũ), T-bone tạm hết */
const tb = code => tables.find(t => t.code === code);
const todayOrders = [];
{
  const hung = U('hung.pham'), linh = U('linh.tran');
  const mk = (code, ago, lines) => {
    const t = tb(code); if (!t) return;
    const at = addMin(NOW, -ago);
    const id = nid('order');
    const oc = nextCode('DH', TODAY);
    out.orders.push({ id, code: oc, table: t.id, tableCode: code, res: null, guests: code === 'VIP01' ? 6 : code === 'SV01' ? 3 : 4, status: 'open', source: 'qr', by: null, at, closed: null, total: 0 });
    todayOrders.push(id);
    for (const l of lines) {
      const d = dishBy[l.c];
      const c = addMin(NOW, -l.ago);
      const st = l.st;
      const it = { id: nid('item'), order: id, set: null, batch: l.b ?? 1, dish: d.id, name: d.name, unit: d.price, qty: l.qty, note: l.note ?? null, status: st, via: 'customer', created: c,
        started: ['cooking', 'done', 'served'].includes(st) ? addMin(c, st === 'cooking' ? 9 : 5) : null, startedBy: hung,
        done: ['done', 'served'].includes(st) ? addMin(c, 20) : null, kitchen: ['done', 'served'].includes(st) ? hung : null,
        served: st === 'served' ? addMin(c, 22) : null, servedBy: st === 'served' ? linh : null };
      if (st === 'cancelled') Object.assign(it, { cancelSource: 'kitchen', cancelReason: 'Hết nguyên liệu', cancelledBy: hung, cancelledAt: addMin(c, 2) });
      out.items.push(it);
      if (st !== 'cancelled') for (const u of recipes[d.id] ?? []) {
        if (stock[u.ing].kitchen < u.q * l.qty) continue;
        txn(u.ing, 'export', 'sale', -u.q * l.qty, -u.q * l.qty, c, null, { doc: oc, oi: it.id, reason: `Bán món ${d.name} × ${l.qty} – bàn ${code}` });
      }
    }
    return id;
  };
  mk('T03', 18, [{ c: 'MA022', qty: 2, st: 'cooking', ago: 18 }, { c: 'MA013', qty: 1, st: 'cooking', note: 'Ít tiêu', ago: 18 }, { c: 'MA008', qty: 1, st: 'pending', note: 'Chín vừa (medium), sốt tiêu đen', ago: 18 }, { c: 'MA031', qty: 2, st: 'pending', note: 'Ít ngọt', ago: 3, b: 2 }]);
  const vip = mk('VIP01', 42, [{ c: 'MA003', qty: 2, st: 'served', ago: 42 }, { c: 'MA006', qty: 1, st: 'served', note: 'Chín vừa (medium)', ago: 42 }, { c: 'MA002', qty: 2, st: 'done', ago: 40 }, { c: 'MA001', qty: 1, st: 'done', ago: 26, b: 2 }, { c: 'MA010', qty: 1, st: 'cancelled', note: 'Chín tái', ago: 26, b: 2 }]);
  mk('SV01', 65, [{ c: 'MA023', qty: 1, st: 'served', ago: 65 }, { c: 'MA026', qty: 1, st: 'served', ago: 65 }, { c: 'MA037', qty: 2, st: 'served', ago: 65 }]);
  if (vip) out.requests.push({ table: tb('VIP01').id, order: vip, type: 'payment', method: 'transfer', status: 'new', at: addMin(NOW, -1), vatName: 'Công ty CP Hoa Sen Xanh', vatTax: '0109876543' });
}

/* ---------- lịch đặt sắp tới (hôm nay còn lại + 7 ngày) */
{
  // Hôm nay: bàn đang có khách + Sảnh chính để trống cho khách vãng lai (lịch đặt hôm nay xếp ở khu khác)
  const busyToday = new Set(['T03', 'VIP01', 'SV01', ...tables.filter(t => t.area === 'Sảnh chính').map(t => t.code)]);
  for (let k = 0; k <= 7; k++) {
    const day = new Date(TODAY.getTime() + k * DAY);
    const n = k === 0 ? 3 : Math.round(tablesForDay(day) * C.ti_le_ban_dat_truoc * 1.1);
    const want = [];
    for (let i = 0; i < n; i++) want.push(Math.round(seatMinute(day) / 15) * 15);
    if (k === 0) { // luôn có lịch trong 2 giờ tới (kịch bản mở bàn theo lịch)
      const h = hours[String(day.getDay())];
      const nowMin = NOW.getHours() * 60 + NOW.getMinutes();
      for (const plus of [45, 90]) { const m = Math.ceil((nowMin + plus) / 15) * 15; if (h && m <= hm(h.to) - 60 && m >= hm(h.from)) want.push(m); }
    }
    for (const m of want.sort((a, b) => a - b)) {
      const at = addMin(day, m);
      if (at <= addMin(NOW, 20)) continue;
      const guests = partySize();
      const t = freeTable(guests, addMin(at, -15), addMin(at, 135), k === 0 ? busyToday : undefined);
      if (!t) continue;
      (tableBusy[t.id] ??= []).push([addMin(at, -15), addMin(at, 135)]);
      makeReservation({ at, guests, areaId: t.areaId, table: chance(0.85) ? t.id : null, status: chance(0.8) ? 'confirmed' : 'pending',
        note: chance(0.25) ? pick(['Sinh nhật, chuẩn bị bánh giúp', 'Cần ghế trẻ em', 'Bàn gần cửa sổ', 'Tiếp khách công ty', 'Kỷ niệm ngày cưới']) : null });
    }
  }
}

/* ---------- chấm công + lương */
{
  const linh = U('linh.tran');
  const past = assignments.filter(a => a.date < TODAY);
  for (const a of past) {
    if (chance(0.02)) continue; // vắng
    const role = users[a.username].role;
    const camera = role === 'waiter';
    const inAt = addSec(addMin(a.start, ri(-12, 9)), ri(0, 59));
    const outAt = addSec(addMin(a.end, ri(-4, 14)), ri(0, 59));
    const late = Math.max(0, Math.round((inAt - a.start) / 60000));
    out.att.push({ id: nid('att'), assignment: a.id, user: a.user, date: a.date, in: inAt, out: outAt, source: camera ? 'camera' : 'excel',
      late: camera && late > 0 ? late : null, early: null, dist: camera ? (0.18 + rnd() * 0.2).toFixed(4) : null,
      purged: camera && daysAgo(a.date) > 30 ? addMin(a.date, 31 * 1440) : null, by: camera ? null : linh, created: camera ? inAt : dayAt(new Date(a.date.getTime() + DAY), 9, 0) });
  }
  // 2 dòng quên chấm ra trong tháng này
  const monthStart = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);
  const thisMonth = out.att.filter(x => x.date >= monthStart && x.source === 'excel').sort((a, b) => b.date - a.date || b.id - a.id).slice(0, 2);
  for (const x of thisMonth) { x.out = null; x.note = 'Quên chấm ra'; }
  // kỳ lương các tháng đã qua có đủ ngày
  for (let m = new Date(START.getFullYear(), START.getMonth(), 1); m < monthStart; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    if (m < START) continue;
    const end = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    const id = nid('period');
    out.periods.push({ id, name: `Tháng ${p2(m.getMonth() + 1)}/${m.getFullYear()}`, start: m, end, created: addMin(end, 1440 + 480), closed: dayAt(new Date(end.getTime() + 2 * DAY), 10, 0), by: linh });
    const hrs = {};
    for (const x of out.att) if (x.date >= m && x.date <= end && x.out) hrs[x.user] = (hrs[x.user] ?? 0) + (x.out - x.in) / 3600000;
    for (const [uid, h] of Object.entries(hrs)) {
      const u = Object.values(users).find(z => z.id === Number(uid));
      const hours2 = Math.round(h * 100) / 100;
      const allow = u.u === 'linh.tran' ? 300000 : 0;
      out.payrolls.push({ period: id, user: u.id, role: u.roleName, hours: hours2, rate: Number(u.rate), base: Number(u.base), allow,
        total: Math.round(hours2 * Number(u.rate)) + Number(u.base) + allow, note: allow ? 'Phụ cấp trách nhiệm thu ngân' : null, at: dayAt(new Date(end.getTime() + 2 * DAY), 9, 30), by: linh });
    }
  }
}

/* ---------- mã hóa đơn theo đúng thứ tự giờ lập (mã được cấp lúc lập) */
{
  for (const k of Object.keys(seq)) if (k.startsWith('HD')) delete seq[k];
  for (const v of [...out.invoices].sort((a, b) => a.at - b.at)) v.code = nextCode('HD', v.at);
}

/* ================================================================== 8. ghi câu lệnh SQL */
const esc = v => {
  if (v === null || v === undefined) return 'NULL';
  if (v instanceof Date) return `'${dt(v)}'`;
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
};
const sql = [];
function ins(table, cols, rows) {
  for (let i = 0; i < rows.length; i += 400) {
    sql.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES\n` + rows.slice(i, i + 400).map(r => '(' + r.map(esc).join(', ') + ')').join(',\n') + ';');
  }
}

sql.push('SET NAMES utf8mb4;', "SET time_zone = '+07:00';", 'SET FOREIGN_KEY_CHECKS = 0;', 'SET @rms_restore = 1;', 'START TRANSACTION;');
sql.push('UPDATE chat_conversations SET order_id = NULL WHERE order_id IS NOT NULL;');
for (const t of ['payments', 'invoices', 'service_requests', 'table_messages', 'order_items', 'order_sets', 'orders', 'reservations', 'payrolls', 'payroll_periods', 'attendances',
  'shift_assignments', 'stock_transactions', 'stock_issue_items', 'stock_issues', 'stocktake_items', 'stocktake_events', 'stocktakes', 'goods_receipt_items', 'goods_receipts',
  'supplier_payments', 'purchase_order_events', 'purchase_order_items', 'purchase_orders', 'notification_recipients', 'notifications']) sql.push(`DELETE FROM ${t};`);
sql.push("DELETE FROM doc_sequences WHERE seq_key REGEXP '^(DH|HD|PM|PN|PX|KK|TT)[0-9]{4}$' OR seq_key = 'DB';");

ins('shift_assignments', ['id', 'shift_id', 'user_id', 'work_date', 'area_id', 'created_by', 'created_at'],
  assignments.map(a => [a.id, a.shift, a.user, ds(a.date), a.area, U('tuan.nguyen'), dayAt(new Date(a.date.getTime() - 3 * DAY), 16, 0)]));
ins('attendances', ['id', 'assignment_id', 'user_id', 'work_date', 'check_in', 'check_out', 'check_in_distance', 'check_out_distance', 'late_minutes', 'photos_purged_at', 'note', 'source', 'created_by', 'created_at'],
  out.att.map(x => [x.id, x.assignment, x.user, ds(x.date), x.in, x.out, x.dist, x.out && x.dist ? x.dist : null, x.late, x.purged, x.note ?? null, x.source, x.by, x.created]));
ins('payroll_periods', ['id', 'name', 'start_date', 'end_date', 'status', 'created_by', 'created_at', 'closed_by', 'closed_at'],
  out.periods.map(p => [p.id, p.name, ds(p.start), ds(p.end), 'closed', p.by, p.created, p.by, p.closed]));
ins('payrolls', ['period_id', 'user_id', 'role_name', 'worked_hours', 'hourly_rate', 'base_salary', 'allowance', 'deduction', 'total_amount', 'note', 'calculated_by', 'calculated_at'],
  out.payrolls.map(p => [p.period, p.user, p.role, p.hours, p.rate, p.base, p.allow, 0, p.total, p.note, p.by, p.at]));

ins('reservations', ['id', 'code', 'customer_name', 'phone', 'guests', 'reserved_at', 'duration_minutes', 'area_id', 'table_id', 'note', 'status', 'source', 'created_by', 'created_at', 'updated_at'],
  out.reservations.map(r => [r.id, r.code, r.name, r.phone, r.guests, r.at, r.duration, r.area, r.table, r.note, r.status, r.source, r.by, r.created, r.updated]));
ins('orders', ['id', 'code', 'table_id', 'reservation_id', 'guests', 'status', 'source', 'note', 'created_by', 'created_at', 'updated_at', 'closed_at'],
  out.orders.map(o => [o.id, o.code, o.table, o.res, o.guests, o.status, o.source, o.note ?? null, o.by, o.at, o.closed ?? o.at, o.closed]));
ins('order_sets', ['id', 'order_id', 'combo_id', 'set_name', 'set_price', 'created_at'], out.sets.map(s => [s.id, s.order, s.combo, s.name, s.price, s.at]));
ins('order_items', ['id', 'order_id', 'order_set_id', 'batch_no', 'dish_id', 'dish_name', 'unit_price', 'quantity', 'note', 'status', 'added_via', 'confirmed_by', 'confirmed_at',
  'kitchen_user_id', 'started_by', 'served_by', 'created_at', 'started_at', 'completed_at', 'served_at', 'cancel_source', 'cancel_reason', 'cancelled_by', 'cancelled_at'],
  out.items.map(i => [i.id, i.order, i.set, i.batch, i.dish, i.name, i.unit, i.qty, i.note, i.status, i.via, i.confirmedBy ?? null, i.confirmedAt ?? null,
    i.done ? i.kitchen : null, i.started ? (i.startedBy ?? i.kitchen) : null, i.servedBy ?? null, i.created, i.started ?? null, i.done ?? null, i.served ?? null,
    i.cancelSource ?? null, i.cancelReason ?? null, i.cancelledBy ?? null, i.cancelledAt ?? null]));
ins('invoices', ['id', 'code', 'order_id', 'subtotal', 'discount_amount', 'tax_amount', 'total_amount', 'status', 'vat_company_name', 'vat_tax_code', 'cashier_id', 'created_at', 'paid_at'],
  out.invoices.map(v => [v.id, v.code, v.order, v.total, 0, 0, v.total, 'paid', v.vatName ?? null, v.vatTax ?? null, v.cashier, v.at, v.paid]));
ins('payments', ['invoice_id', 'method', 'amount', 'cash_given', 'transaction_ref', 'paid_at', 'received_by'],
  out.payments.map(p => [p.inv, p.method, p.amount, p.given, p.ref, p.at, U('khu.thu.ngan')]));
ins('service_requests', ['table_id', 'order_id', 'request_type', 'payment_method', 'vat_company', 'vat_tax_code', 'status', 'received_by', 'created_at', 'done_at'],
  out.requests.map(r => [r.table, r.order, r.type, r.method, r.vatName ?? null, r.vatTax ?? null, r.status, r.status === 'done' ? U('khu.thu.ngan') : null, r.at, r.done ?? null]));

ins('purchase_orders', ['id', 'code', 'name', 'supplier_id', 'status', 'order_date', 'receive_status', 'ordered_at', 'ordered_by', 'expected_at', 'note', 'discount', 'tax_percent', 'other_cost', 'late_notified', 'created_by', 'created_at', 'updated_at'],
  out.pos.map(p => [p.id, p.code, p.name, p.sup, p.status, ds(p.orderDate), p.receive, p.orderedAt, p.orderedBy, ds(p.expected), p.note, 0, 0, 0, p.late, p.by, p.at, p.lastReceipt ?? p.at]));
ins('purchase_order_items', ['id', 'purchase_order_id', 'ingredient_id', 'purchase_unit', 'factor', 'qty_ordered', 'qty_received', 'unit_price', 'sort_order'],
  out.poItems.map(i => [i.id, i.po, i.ing, i.unit, i.factor, q3(i.qty), i.recv().toFixed(3), i.price, i.sort]));
ins('purchase_order_events', ['purchase_order_id', 'event', 'reason', 'note', 'created_by', 'created_at'], out.poEvents.map(e => [e.po, e.event, e.reason, e.note, e.by, e.at]));
ins('goods_receipts', ['id', 'code', 'kind', 'purchase_order_id', 'supplier_id', 'source_name', 'note', 'total_value', 'status', 'created_by', 'created_at'],
  out.receipts.map(r => [r.id, r.code, r.kind, r.po, r.sup, r.source, r.note, r.total, 'posted', r.by, r.at]));
ins('goods_receipt_items', ['id', 'receipt_id', 'ingredient_id', 'purchase_order_item_id', 'unit', 'factor', 'qty', 'unit_price', 'amount', 'stock_qty', 'stock_unit_cost', 'prev_qty', 'prev_avg_cost'],
  out.rItems.map(i => [i.id, i.receipt, i.ing, i.poi, i.unit, i.factor, q3(i.qty), i.price, i.amount, q3(i.stockQty), i.stockCost, q3(i.prevQty), i.prevCost]));
ins('stock_issues', ['id', 'code', 'reason', 'location', 'receiver_id', 'note', 'total_value', 'status', 'created_by', 'created_at'],
  out.issues.map(s => [s.id, s.code, s.reason, s.location, s.receiver, s.note, s.total, 'posted', s.by, s.at]));
ins('stock_issue_items', ['issue_id', 'ingredient_id', 'qty', 'unit_cost', 'value'], out.iItems.map(i => [i.issue, i.ing, q3(i.qty), i.cost, i.value]));
ins('stocktakes', ['id', 'code', 'location', 'scope', 'scope_groups', 'note', 'status', 'reject_reason', 'submitted_at', 'approved_by', 'approved_at', 'created_by', 'created_at', 'updated_at'],
  out.stocktakes.map(s => [s.id, s.code, 'main', 'group', s.group, null, s.status, s.reject, s.submitted, s.approvedAt && s.status !== 'matched' ? U('tuan.nguyen') : null, s.approvedAt, s.by, s.at, s.approvedAt ?? s.submitted]));
ins('stocktake_items', ['stocktake_id', 'ingredient_id', 'book_qty', 'actual_qty', 'counted_at', 'reason', 'est_unit_cost', 'adjust_unit_cost', 'adjust_value'],
  out.sItems.map(i => [i.stk, i.ing, q3(i.book), q3(i.actual), i.countedAt, i.reason, i.est, i.adjCost, i.adjValue]));
ins('stocktake_events', ['stocktake_id', 'event', 'note', 'created_by', 'created_at'], out.sEvents.map(e => [e.stk, e.event, e.note, e.by, e.at]));
ins('supplier_payments', ['id', 'code', 'supplier_id', 'purchase_order_id', 'amount', 'method', 'reference', 'paid_at', 'note', 'status', 'created_by'],
  out.spay.map(p => [p.id, p.code, p.sup, p.po, p.amount, p.method, p.ref, p.at, p.note, 'valid', p.by]));
const txType = t => t;
ins('stock_transactions', ['id', 'ingredient_id', 'txn_type', 'move_type', 'doc_code', 'quantity_change', 'kitchen_change', 'unit_cost', 'purchase_order_item_id', 'receipt_id', 'issue_id', 'stocktake_id', 'order_item_id', 'reason', 'created_by', 'created_at'],
  out.txns.map(t => [t.id, t.ing, txType(t.type), t.move, t.doc ?? null, q3(t.qty), q3(t.kitchen), t.cost == null ? null : Math.round(t.cost * 100) / 100, t.poi ?? null, t.receipt ?? null, t.issue ?? null, t.stk ?? null, t.oi ?? null, t.reason ?? null, t.by, t.at]));
ins('notifications', ['id', 'type_code', 'title', 'content', 'ref_table', 'ref_id', 'created_at', 'expires_at'],
  out.notes.map(n => [n.id, n.type, n.title.slice(0, 150), n.content?.slice(0, 500) ?? null, n.refTable, n.refId, n.at, addMin(n.at, 30 * 1440)]));
ins('notification_recipients', ['notification_id', 'user_id', 'is_read', 'read_at'], out.noteRcpt.map(r => [r.id, r.user, r.read ? 1 : 0, r.read ? addMin(r.at, ri(5, 240)) : null]));

// tồn cuối, giá vốn, mức cảnh báo
for (const g of Object.values(ingById)) {
  const s = stock[g.id];
  const lvl = s.total <= 0 ? 'out' : s.total <= g.min ? 'low' : 'ok';
  const kl = g.kmin == null ? 'ok' : s.kitchen <= 0 ? 'out' : s.kitchen <= g.kmin ? 'low' : 'ok';
  sql.push(`UPDATE ingredients SET stock_qty = ${q3(s.total)}, kitchen_qty = ${q3(s.kitchen)}, avg_cost = ${s.avg == null ? 'avg_cost' : (Math.round(s.avg * 100) / 100)}, alert_level = '${lvl}', kitchen_alert = '${kl}' WHERE id = ${g.id};`);
}
// mã chứng từ
const seqRows = Object.entries(seq).map(([k, v]) => [k, v]);
ins('doc_sequences', ['seq_key', 'last_no'], seqRows);
// bàn + món tạm hết
sql.push("UPDATE dining_tables SET status = 'available' WHERE status IN ('occupied','reserved');");
sql.push(`UPDATE dining_tables SET status = 'occupied' WHERE code IN ('T03','VIP01','SV01');`);
sql.push('UPDATE dishes SET sold_out_date = NULL, sold_out_by = NULL WHERE sold_out_date IS NOT NULL;');
if (dishBy.MA010) sql.push(`UPDATE dishes SET sold_out_date = '${ds(TODAY)}', sold_out_by = ${U('khu.bep')} WHERE code = 'MA010';`);
sql.push('COMMIT;', 'SET @rms_restore = NULL;', 'SET FOREIGN_KEY_CHECKS = 1;');

/* ================================================================== 9. tự kiểm */
{
  const errs = [];
  const invByOrder = Object.fromEntries(out.invoices.map(v => [v.order, v]));
  for (const o of out.orders) {
    if (o.status !== 'completed') continue;
    const sum = out.items.filter(i => i.order === o.id && i.status !== 'cancelled').reduce((s, i) => s + i.unit * i.qty, 0);
    if (!invByOrder[o.id] || invByOrder[o.id].total !== sum) errs.push(`Hóa đơn lệch đơn ${o.code}`);
  }
  for (const v of out.invoices) { const p = out.payments.filter(x => x.inv === v.id).reduce((s, x) => s + x.amount, 0); if (p !== v.total) errs.push(`Thanh toán lệch ${v.code}`); }
  for (const s of out.sets) { const t = out.items.filter(i => i.set === s.id).reduce((a, i) => a + i.unit * i.qty, 0); if (t !== s.price) errs.push(`Set lệch ${s.id}`); }
  const codes = new Set();
  for (const list of [out.orders, out.invoices, out.pos, out.receipts, out.issues, out.stocktakes, out.reservations, out.spay]) for (const x of list) { if (codes.has(x.code)) errs.push('Trùng mã ' + x.code); codes.add(x.code); }
  const sumT = {};
  for (const t of out.txns) { const s = (sumT[t.ing] ??= { t: 0, k: 0 }); s.t += t.qty; s.k += t.kitchen; }
  for (const g of Object.values(ingById)) { const s = sumT[g.id] ?? { t: 0, k: 0 }; if (s.t !== stock[g.id].total || s.k !== stock[g.id].kitchen) errs.push(`Sổ kho lệch ${g.code}`); }
  if (errs.length) die('Tự kiểm không đạt:\n' + errs.slice(0, 20).join('\n'));
}

/* ================================================================== 10. nạp */
const completed = out.orders.filter(o => o.status === 'completed');
const revenue = out.invoices.reduce((s, v) => s + v.total, 0);
const pastDays = DAYS.length - 1;
log(`Khoảng: ${ds(START)} → ${ds(TODAY)} (${DAYS.length} ngày)`);
log(`Đơn: ${out.orders.length} (hoàn tất ${completed.length}, hủy ${out.orders.filter(o => o.status === 'cancelled').length}, đang mở ${todayOrders.length}); món: ${out.items.length}`);
log(`Doanh thu: ${(revenue / 1e9).toFixed(2)} tỷ; trung bình ${(completed.length / pastDays).toFixed(1)} bàn/ngày, ${Math.round(revenue / completed.length / 1000)}k/hóa đơn, ${(completed.reduce((s, o) => s + o.guests, 0) / completed.length).toFixed(2)} khách/bàn`);
log(`Đặt bàn: ${out.reservations.length}; ca làm: ${assignments.length}; chấm công: ${out.att.length}; kỳ lương: ${out.periods.length}`);
log(`Kho: ${out.pos.length} phiếu mua, ${out.receipts.length} phiếu nhập, ${out.issues.length} phiếu xuất/chuyển, ${out.stocktakes.length} kiểm kê, ${out.spay.length} lần trả nợ, ${out.txns.length} dòng sổ kho; thông báo ${out.notes.length}`);
const outFile = ONLY_WRITE ? path.resolve(ONLY_WRITE) : path.join(os.tmpdir(), `rms-nap-mau-${process.pid}.sql`);
fs.writeFileSync(outFile, sql.join('\n') + '\n');
diag();
if (ONLY_WRITE) { log(`Đã ghi ${outFile}`); process.exit(0); }
log('Đang nạp...');
runFile(outFile);
fs.unlinkSync(outFile);
log(`Xong: đã nạp dữ liệu mẫu 2 tháng vào ${DB}.`);
function diag() {
  if (!process.env.RMS_DIAG) return;
  const bySup = {}; for (const p of out.pos) bySup[suppliers[p.sup].code] = (bySup[suppliers[p.sup].code] ?? 0) + 1;
  console.log('PO theo NCC', bySup, 'khách về vì hết bàn', LOST.n);
  const nt = {}; for (const n of out.notes) nt[n.type + ':' + n.title.split(' ').slice(-2).join(' ')] = (nt[n.type + ':' + n.title.split(' ').slice(-2).join(' ')] ?? 0) + 1;
  console.log('thông báo', nt);
  const lv = {}; for (const g of Object.values(ingById)) { const s = stock[g.id]; const l = s.total <= 0 ? 'out' : s.total <= g.min ? 'low' : 'ok'; lv[l] = (lv[l] ?? 0) + 1; if (l !== 'ok' && g.active) console.log('  ', l, g.code, g.name, fmtQ(s.total)); }
  console.log('mức tồn', lv);
  const dc = {}; for (const i of out.items) if (i.status !== 'cancelled') dc[i.name] = (dc[i.name] ?? 0) + i.qty;
  console.log(Object.entries(dc).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${k}: ${v}`).join('\n'));
  const per = {}; for (const o of out.orders) if (o.status === 'completed') { const k = ds(o.at); per[k] = (per[k] ?? 0) + 1; }
  console.log('bàn/ngày', Object.values(per).join(' '));
}
