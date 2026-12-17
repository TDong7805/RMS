// BUG-004 (mới): giới hạn 5 lần nhập sai PIN thu ngân bị vượt khi gửi đồng thời; PIN được kiểm trước điều kiện nghiệp vụ
// nên gọi "mở ca két" khi đã có ca mở thành cách dò PIN không để lại dữ liệu (đúng → 409, sai → 422).
// Tự bật PIN, đặt PIN cho linh.tran, cuối bài đặt lại PIN (xóa bộ đếm) và tắt PIN.
import { login, sql, fakeClockIn, verdict, PW } from './lib.mjs';

fakeClockIn(['cashier']);
const mgr = await login('tuan.nguyen');
const linh = await login('linh.tran');
const quay = await login('khu.thu.ngan');
const linhId = sql("SELECT id FROM users WHERE username = 'linh.tran'");
const PIN = '2580';
const resetPin = () => linh.req('PUT', '/api/toi/pin', { currentPassword: PW, pin: PIN, confirmPin: PIN });
const open = (pin, cash = 0) => quay.req('POST', '/api/thu-ngan/cash-sessions', { openingCash: cash, cashierId: linhId, cashierPin: pin });

try {
  await mgr.req('PUT', '/api/settings/cashier-pin', { required: true });
  await resetPin();
  const cur = await quay.req('GET', '/api/thu-ngan/cash-sessions/current');
  if (!cur.data?.session) await open(PIN, 500000);

  // Dò PIN không để lại dấu vết: đã có ca mở thì PIN đúng → 409, PIN sai → 422
  const right = await open(PIN);
  const wrong = await open('1111');
  await resetPin();

  // 40 PIN sai gửi cùng lúc
  const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => open(String(3000 + i * 7).padStart(4, '0'))));
  const tally = {};
  rs.forEach((r) => (tally[r.status] = (tally[r.status] ?? 0) + 1));
  const checked = tally[422] ?? 0;
  verdict('BUG-004', checked > 5 || (right.status === 409 && wrong.status === 422), [
    `Đã có ca mở: PIN đúng → ${right.status} "${right.data?.message}"; PIN sai → ${wrong.status} ${JSON.stringify(wrong.data?.fields)}`,
    `40 PIN sai đồng thời → ${JSON.stringify(tally)} (đúng luật: tối đa 5 lần được kiểm = 422, còn lại 429)`,
  ].join('\n'));
} finally {
  await resetPin();
  await mgr.req('PUT', '/api/settings/cashier-pin', { required: false });
}
