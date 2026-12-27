// Chạy thử RMS.postman_collection.json không cần Postman / Newman (21/12/2026).
// Mô phỏng phần Postman mà collection dùng: biến {{...}} và {{$timestamp}}, cookie phiên, script prerequest / test
// với pm.environment, pm.response, pm.test, pm.expect (một phần cú pháp Chai).
//   RMS_API=http://localhost:8081 node tests/postman/chay-thu.mjs
// Chỉ chạy trên backend test (rms_test). In mỗi kiểm tra PASS / FAIL như bộ tests/api; có FAIL thì thoát mã 1.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const col = JSON.parse(readFileSync(path.join(HERE, 'RMS.postman_collection.json'), 'utf8'));
const envFile = JSON.parse(readFileSync(path.join(HERE, 'RMS-test.postman_environment.json'), 'utf8'));
const env = new Map(envFile.values.map((v) => [v.key, v.value]));
if (process.env.RMS_API) env.set('baseUrl', process.env.RMS_API.replace(/\/$/, ''));

let cookie = '';
let pass = 0, fail = 0;
const sub = (s) => s.replace(/\{\{(\$?[\w]+)\}\}/g, (_, k) => (k === '$timestamp' ? String(Math.floor(Date.now() / 1000)) : env.get(k) ?? ''));

function expect(v) {
  const fail = (msg) => { throw new Error(msg + ' — thực tế: ' + JSON.stringify(v)?.slice(0, 200)); };
  const c = {
    eql: (x) => isDeepStrictEqual(v, x) || fail(`cần ${JSON.stringify(x)}`),
    equal: (x) => v === x || fail(`cần ${JSON.stringify(x)}`),
    include: (x) => (v?.includes?.(x) ? true : fail(`cần chứa ${JSON.stringify(x)}`)),
    a: (t) => (t === 'array' ? Array.isArray(v) : t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v) : typeof v === t) || fail(`cần kiểu ${t}`),
    above: (n) => v > n || fail(`cần lớn hơn ${n}`),
    property: (k) => (v != null && Object.prototype.hasOwnProperty.call(v, k)) || fail(`cần có thuộc tính ${k}`),
    match: (re) => re.test(v) || fail(`cần khớp ${re}`),
  };
  c.an = c.a;
  c.to = c; c.be = c; c.have = c;
  return c;
}

async function run(item, folder) {
  const pm = {
    environment: { get: (k) => env.get(k), set: (k, v) => env.set(k, v) },
    test: (name, fn) => {
      try { fn(); pass++; console.log(`PASS ${folder} › ${item.name} › ${name}`); }
      catch (e) { fail++; console.log(`FAIL ${folder} › ${item.name} › ${name} — ${e.message}`); }
    },
    expect,
  };
  const script = (kind) => item.event?.filter((e) => e.listen === kind).forEach((e) => new Function('pm', e.script.exec.join('\n'))(pm));
  script('prerequest');
  const r = item.request;
  const headers = Object.fromEntries((r.header ?? []).map((h) => [h.key, sub(h.value)]));
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(sub(r.url.raw), { method: r.method, headers, body: r.body ? sub(r.body.raw) : undefined, redirect: 'manual' });
  const set = res.headers.get('set-cookie');
  if (set) cookie = /max-age=0|expires=thu, 01 jan 1970/i.test(set) ? '' : set.split(';')[0];
  const text = await res.text();
  pm.response = { code: res.status, text: () => text, json: () => JSON.parse(text) };
  pm.response.to = { have: { status: (n) => { if (res.status !== n) throw new Error(`cần ${n} — thực tế: ${res.status} ${text.slice(0, 200)}`); } } };
  try { script('test'); }
  catch (e) { fail++; console.log(`FAIL ${folder} › ${item.name} › (script lỗi) — ${e.message}`); }
}

for (const f of col.item) {
  for (const it of f.item) await run(it, f.name.split('.')[0]);
}
console.log(`\n${pass} PASS, ${fail} FAIL`);
process.exit(fail ? 1 : 0);
