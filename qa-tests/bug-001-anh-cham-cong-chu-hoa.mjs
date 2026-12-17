// BUG-001: khách không đăng nhập tải được ảnh chấm công khi viết hoa thư mục trong đường dẫn (Windows / NTFS).
// Cần biến RMS_UPLOADS = thư mục ảnh của backend test (vd. backend/uploads-test-kt24).
import fs from 'node:fs';
import path from 'node:path';
import { client, verdict } from './lib.mjs';

const uploads = process.env.RMS_UPLOADS;
if (!uploads) { console.error('Đặt RMS_UPLOADS = thư mục ảnh của backend test'); process.exit(2); }
const dir = path.join(uploads, 'cham-cong');
fs.mkdirSync(dir, { recursive: true });
const file = 'qa-bug-001.jpg';
fs.writeFileSync(path.join(dir, file), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

const anon = client();
const lower = await anon.req('GET', `/uploads/cham-cong/${file}`);
const upper = await anon.req('GET', `/uploads/CHAM-CONG/${file}`);
fs.rmSync(path.join(dir, file));
verdict('BUG-001', lower.status !== 200 && upper.status === 200,
  `/uploads/cham-cong → ${lower.status}; /uploads/CHAM-CONG → ${upper.status} ${upper.headers.get('content-type')}`);
