// BUG-006: backend tin X-Forwarded-For từ mọi kết nối có IP nội bộ (Tomcat mặc định tin 10/8, 172.16/12, 192.168/16, 127/8).
// Máy khác trong LAN quán tự gửi header này là đổi được "IP của mình":
//  (a) vượt kiểm tra "đang dùng WiFi quán" khi chấm công, (b) vượt giới hạn 5 lượt đặt bàn / IP.
// Sau khi sửa (server.tomcat.remoteip.internal-proxies) chỉ proxy cùng máy (127.0.0.1 / ::1) được tin. Vì vậy bài này gọi
// backend qua IP LAN của chính máy test (kết nối KHÔNG phải loopback = giống một máy khác trong LAN), không qua localhost.
import os from 'node:os';
import { BASE, login, localDate, rnd, verdict } from './lib.mjs';

const lanIp = Object.values(os.networkInterfaces()).flat().find((a) => a && a.family === 'IPv4' && !a.internal)?.address;
if (!lanIp) {
  console.log('BUG-006: SKIP — máy test không có IP LAN để mô phỏng máy khác trong mạng nội bộ');
  process.exit(0);
}
const LAN = BASE.replace(/\/\/[^/:]+/, '//' + lanIp);

/** Gọi qua IP LAN, giữ cookie riêng. */
function lanClient() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(LAN + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* không có thân */ }
    return { status: res.status, data };
  };
}

const mgr = await login('tuan.nguyen');
const cur = (await mgr.req('GET', '/api/settings/attendance')).data;
const orig = { ...cur };
delete orig.currentIp;
let wifiNo, wifiYes;
try {
  await mgr.req('PUT', '/api/settings/attendance', { ...orig, allowedNetworks: '10.20.30.0/24' });
  const nv = lanClient();
  await nv('POST', '/api/auth/login', { username: 'nam.hoang', password: 'Rms@2026' });
  wifiNo = (await nv('GET', '/api/toi/clock')).data;
  wifiYes = (await nv('GET', '/api/toi/clock', undefined, { 'X-Forwarded-For': '10.20.30.45' })).data;
} finally {
  await mgr.req('PUT', '/api/settings/attendance', orig);
}

// Đặt bàn: hết 5 lượt / IP rồi thử đổi IP bằng header
const anon = lanClient();
const body = () => ({ customerName: 'QA ' + rnd(), phone: '09' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0'),
  guests: 2, date: localDate(20), time: '12:00' });
const plain = [];
for (let i = 0; i < 6; i++) plain.push((await anon('POST', '/api/public/reservations', body())).status);
const spoof = (await anon('POST', '/api/public/reservations', body(), { 'X-Forwarded-For': '203.0.113.200' })).status;

verdict('BUG-006', wifiNo?.networkOk === false && wifiYes?.networkOk === true || (plain.includes(429) && spoof === 201), [
  `Gọi qua IP LAN ${lanIp}. Chấm công, WiFi quán 10.20.30.0/24: không header → ip ${wifiNo?.ip}, networkOk=${wifiNo?.networkOk}; kèm X-Forwarded-For → ip ${wifiYes?.ip}, networkOk=${wifiYes?.networkOk}`,
  `Đặt bàn công khai cùng IP: ${plain.join(',')}; thêm X-Forwarded-For → ${spoof}`,
].join('\n'));
