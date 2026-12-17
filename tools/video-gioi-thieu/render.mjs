// Dựng video giới thiệu nhà hàng (trang chủ, khối "Bếp của chúng tôi") từ ẢNH CÓ SẴN: mỗi ảnh phóng / lia chậm (Ken Burns),
// chuyển cảnh mờ dần, chỉnh màu ấm, tàn than bay lên, viền tối. Không có chữ (chữ nằm trên trang). Cảnh cuối mờ về cảnh đầu
// → video lặp liền mạch. Xuất frontend/public/videos/nha-hang.webm (VP8) + nha-hang-poster.jpg (khung đầu).
//
// Chạy (cần backend/uploads có ảnh của dữ liệu mẫu dev; dùng playwright + ffmpeg của playwright):
//   node tools/video-gioi-thieu/render.mjs
// Tùy chọn: CHROME_PATH=<chrome.exe> (khi playwright chưa tải trình duyệt), FFMPEG=<ffmpeg.exe>.
// Có video quay thật thì chép đè hai file trên (giữ tên), không cần chạy script này.
import { chromium } from '../../frontend/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const U = path.join(ROOT, 'backend/uploads') + '/';
const OUT_DIR = path.join(ROOT, 'frontend/public/videos');
const findFfmpeg = () => {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const base = path.join(os.homedir(), 'AppData/Local/ms-playwright');
  const dir = fs.existsSync(base) ? fs.readdirSync(base).find((d) => d.startsWith('ffmpeg')) : null;
  const exe = dir && fs.readdirSync(path.join(base, dir)).find((f) => f.startsWith('ffmpeg'));
  if (!exe) throw new Error('Không thấy ffmpeg: chạy "npx playwright install ffmpeg" trong frontend, hoặc đặt FFMPEG=<đường dẫn>.');
  return path.join(base, dir, exe);
};

const W = 1280, H = 720, FPS = 25, SHOT = 2.8, FADE = 0.9;
// Ảnh lấy từ dữ liệu mẫu dev (mặt tiền, bếp than, các món, phòng ăn).
// [ảnh, zoom đầu, zoom cuối, tâm x đầu, tâm y đầu, tâm x cuối, tâm y cuối]
const shots = [
  [U + 'restaurant/756b2348-32bf-4387-9a06-31bf8e43997c.jpg', 1.0, 1.14, 0.5, 0.45, 0.5, 0.38],
  [U + 'website/25efd85f-c9da-4a90-8299-5985f463d684.jpg', 1.12, 1.12, 0.42, 0.55, 0.58, 0.6],
  [U + 'dishes/806a9da7-3157-4678-ae8b-749b96a8daaa.jpg', 1.05, 1.2, 0.5, 0.5, 0.52, 0.48],
  [U + 'dishes/5fb17ac8-dbf5-48bb-8339-d18db163de98.jpg', 1.22, 1.06, 0.48, 0.5, 0.5, 0.5],
  [U + 'dishes/6612dac1-14a8-43cb-9ee3-695945212f39.jpg', 1.15, 1.15, 0.44, 0.5, 0.56, 0.5],
  [U + 'sets/cfebdf65-767b-42d2-8734-7589d1e6228e.jpg', 1.04, 1.18, 0.5, 0.52, 0.5, 0.48],
  [U + 'dishes/b25c02c0-d2e1-4914-aa94-ec89545f8e15.jpg', 1.2, 1.05, 0.52, 0.5, 0.48, 0.5],
  [U + 'website/1fc8716a-bb79-4e29-a343-3da2e9533602.jpg', 1.0, 1.16, 0.5, 0.5, 0.5, 0.42],
];
const TOTAL = shots.length * SHOT; // vòng lặp: cảnh cuối mờ sang cảnh đầu
const frames = Math.round(TOTAL * FPS);
fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, 'nha-hang.webm');

const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const p = await b.newPage({ viewport: { width: W, height: H } });
await p.setContent(`<canvas id=c width=${W} height=${H}></canvas>`);
const datas = shots.map((s) => 'data:image/jpeg;base64,' + fs.readFileSync(s[0]).toString('base64'));
await p.evaluate(async ({ shots, datas, W, H, SHOT, FADE, TOTAL }) => {
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(src); i.src = src; });
  const imgs = await Promise.all(datas.map((d) => load(d)));
  const c = document.getElementById('c'); const g = c.getContext('2d');
  // tàn than: hạt cố định (giả ngẫu nhiên có hạt giống) → khung hình lặp lại được
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const embers = Array.from({ length: 46 }, () => ({ x: rnd() * W, y0: rnd(), sp: 0.04 + rnd() * 0.07, r: 0.8 + rnd() * 2.2, ph: rnd() * 6.28, sw: 8 + rnd() * 26 }));
  const ease = (x) => x * x * (3 - 2 * x);
  const drawShot = (i, local, alpha) => {
    const [, z0, z1, x0, y0, x1, y1] = shots[i]; const img = imgs[i];
    const k = Math.min(1, Math.max(0, local / (SHOT + FADE)));
    const z = z0 + (z1 - z0) * k, cx = x0 + (x1 - x0) * k, cy = y0 + (y1 - y0) * k;
    const base = Math.max(W / img.width, H / img.height) * z;
    const dw = img.width * base, dh = img.height * base;
    let dx = W / 2 - cx * dw, dy = H / 2 - cy * dh;
    dx = Math.min(0, Math.max(W - dw, dx)); dy = Math.min(0, Math.max(H - dh, dy));
    g.globalAlpha = alpha; g.drawImage(img, dx, dy, dw, dh); g.globalAlpha = 1;
  };
  window.draw = (t, q = 0.93) => {
    g.fillStyle = '#0b0f0c'; g.fillRect(0, 0, W, H);
    const n = shots.length; const i = Math.floor(t / SHOT) % n; const local = t - i * SHOT;
    drawShot(i, local + FADE, 1);
    if (local > SHOT - FADE) drawShot((i + 1) % n, local - (SHOT - FADE) - 0, ease((local - (SHOT - FADE)) / FADE));
    // chỉnh màu ấm + tối nhẹ
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(214,150,70,0.35)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(40,30,22,0.18)'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    // vignette
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(5,8,6,0.72)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    // tàn than (chu kỳ khớp độ dài video → lặp liền)
    g.globalCompositeOperation = 'lighter';
    for (const e of embers) {
      const cyc = Math.max(1, Math.round(e.sp * TOTAL)); const prog = (e.y0 + (t / TOTAL) * cyc) % 1;
      const y = H * (1.05 - prog * 1.15); const x = e.x + Math.sin(e.ph + (t / TOTAL) * 6.283 * 3) * e.sw;
      const a = Math.sin(prog * Math.PI) * 0.9;
      const gr = g.createRadialGradient(x, y, 0, x, y, e.r * 5);
      gr.addColorStop(0, `rgba(255,196,110,${a})`); gr.addColorStop(0.4, `rgba(230,110,40,${a * 0.45})`); gr.addColorStop(1, 'rgba(200,80,20,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, e.r * 5, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    return c.toDataURL('image/jpeg', q);
  };
}, { shots, datas, W, H, SHOT, FADE, TOTAL });

const ff = spawn(findFfmpeg(), ['-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', 'pipe:0', '-an',
  '-c:v', 'libvpx', '-b:v', '1250k', '-maxrate', '2000k', '-bufsize', '4000k', '-crf', '12', '-qmin', '6', '-qmax', '42', '-deadline', 'good', '-cpu-used', '1', '-g', '75', '-threads', '4', out], { stdio: ['pipe', 'inherit', 'pipe'] });
let err = ''; ff.stderr.on('data', (d) => (err += d));
for (let f = 0; f < frames; f++) {
  const url = await p.evaluate((t) => window.draw(t), f / FPS);
  const buf = Buffer.from(url.split(',')[1], 'base64');
  if (f === 0) fs.writeFileSync(out.replace(/\.webm$/, '-poster.jpg'), Buffer.from((await p.evaluate(() => window.draw(0, 0.72))).split(',')[1], 'base64'));
  if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
}
ff.stdin.end();
const code = await new Promise((r) => ff.on('close', r));
console.log('ffmpeg', code, err.split('\n').slice(-3).join(' | '));
await b.close();
