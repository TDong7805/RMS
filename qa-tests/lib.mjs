/**
 * Thư viện chung cho các test tái hiện lỗi (qa-tests/). Dùng lại tests/lib/env.mjs (sql, fakeClockIn…).
 *
 *   RMS_API      backend ĐANG CHẠY TRÊN CSDL TEST, ví dụ http://localhost:8083
 *   RMS_TEST_DB  tên CSDL test của backend đó, bắt buộc bắt đầu bằng "rms_test"
 *
 * Mỗi file bug-*.mjs in "REPRODUCED" khi lỗi còn, "NOT REPRODUCED" khi đã hết; mã thoát 1 khi lỗi còn.
 */
import { BASE, DB, sql, fakeClockIn, fakeClockOut, localDate } from '../tests/lib/env.mjs';

if (!/^rms_test/.test(DB)) {
  console.error(`qa-tests chỉ chạy trên CSDL test (rms_test*). RMS_TEST_DB hiện là "${DB}".`);
  process.exit(2);
}

export { BASE, DB, sql, fakeClockIn, fakeClockOut, localDate };
export const PW = 'Rms@2026';

/** Một "trình duyệt" giữ cookie riêng. */
export function client(extraHeaders = {}) {
  const jar = {};
  return {
    jar,
    async req(method, path, body, headers = {}) {
      const h = { 'Content-Type': 'application/json', ...extraHeaders, ...headers };
      const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
      if (cookie) h.Cookie = cookie;
      const res = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      for (const sc of res.headers.getSetCookie?.() ?? []) {
        const [pair, ...attrs] = sc.split(';');
        const [k, v] = pair.split('=');
        if (/max-age=0/i.test(attrs.join(';')) || v === '') delete jar[k.trim()]; else jar[k.trim()] = v;
      }
      const text = await res.text();
      let data = null; try { data = JSON.parse(text); } catch { data = text; }
      return { status: res.status, data, headers: res.headers };
    },
  };
}

export async function login(username, password = PW) {
  const c = client();
  const r = await c.req('POST', '/api/auth/login', { username, password });
  if (r.status !== 200) throw new Error(`Đăng nhập ${username} thất bại: ${r.status} ${JSON.stringify(r.data)}`);
  return c;
}

/** Kết luận một test tái hiện. */
export function verdict(id, reproduced, evidence) {
  console.log(`${id}: ${reproduced ? 'REPRODUCED' : 'NOT REPRODUCED'}`);
  if (evidence) console.log(typeof evidence === 'string' ? evidence : JSON.stringify(evidence, null, 2));
  process.exitCode = reproduced ? 1 : 0;
}

/** Chuỗi ngẫu nhiên ngắn để tạo dữ liệu không trùng. */
export const rnd = () => Math.random().toString(36).slice(2, 8);
