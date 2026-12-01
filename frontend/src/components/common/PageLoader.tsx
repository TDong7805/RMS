import { useState, type CSSProperties } from 'react';

/**
 * Màn hình chờ toàn trang, phong cách "Bếp than đêm" của website: tên quán chữ đứng đậm, đèn chụp treo bằng dây mềm từ chân
 * chữ (thả xuống nảy nhẹ, lắc nhỏ dần rồi đứng yên, lâu lâu chớp 2 cái), vệt sáng rọi xuống thanh lửa chạy như đang tải,
 * tàn lửa bay (chỉ ở nền than) + dòng chữ. Cùng khung với màn hình chờ viết sẵn trong index.html (hiện trước khi JavaScript
 * tải xong); CSS lớp .rl-* nằm ở index.html. Sửa thì sửa cả hai chỗ.
 * Nền: ground="coal" luôn nền than (website khách); "auto" theo chế độ sáng / tối (khu nhân viên, trang QR).
 * Chỉ hiện khi phải chờ quá 0,6 giây (tránh nháy khi tải nhanh).
 */

/**
 * Màn hình chờ nối tiếp nhau phải liền mạch (vd. tải khung website → tải dữ liệu quán → tải trang chủ): lúc render, màn hình
 * chờ trước vẫn còn trong DOM (React chỉ gỡ khi gắn xong), nên đọc được mốc bắt đầu của nó.
 *  - còn khung HTML (index.html) → mốc = lúc mở trang;
 *  - còn màn hình chờ React trước đó → dùng lại mốc của nó;
 *  - không còn gì (chuyển trang trong app) → mốc mới, và cả nền lẫn nội dung chỉ hiện sau 0,6 giây (.rl-late) để tải nhanh
 *    không chớp màn đen.
 * Có mốc cũ: đã quá 0,6 giây thì hiện ngay (.rl-now), và đèn / thanh lửa / tàn lửa chạy tiếp đúng nhịp (--rl-t âm).
 */
function startOf(): { epoch: number; fresh: boolean; now: boolean; style?: CSSProperties } {
  const t = typeof performance === 'undefined' ? 0 : performance.now();
  if (typeof document === 'undefined') return { epoch: t, fresh: true, now: false };
  const prev = document.querySelector<HTMLElement>('#root .rl');
  if (!prev) return { epoch: t, fresh: true, now: false };
  const epoch = prev.hasAttribute('data-react') ? Number(prev.dataset.rlEpoch) || 0 : 0;
  return { epoch, fresh: false, now: t - epoch > 600, style: { '--rl-t': `${-Math.round(t - epoch)}ms` } as CSSProperties };
}

export function PageLoader({ ground = 'auto' }: { ground?: 'coal' | 'auto' }) {
  const [start] = useState(startOf);
  return (
    <div
      data-react=""
      data-rl-epoch={Math.round(start.epoch)}
      className={`rl ${ground === 'coal' ? 'rl-coal' : 'rl-auto'}${start.now ? ' rl-now' : ''}${start.fresh ? ' rl-late' : ''}`}
      style={start.style}
      role="status"
      aria-live="polite"
    >
      <div className="rl-embers" aria-hidden>
        <b />
        <b />
        <b />
        <b />
        <b />
        <b />
      </div>
      <p className="rl-name" aria-hidden>
        Royal Beef
      </p>
      <div className="rl-lamp" aria-hidden>
        <svg viewBox="-85 0 170 150">
          <defs>
            <linearGradient id="rl-beam" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="rl-beam-top" />
              <stop offset="1" className="rl-beam-end" />
            </linearGradient>
          </defs>
          <g className="rl-seg rl-s1">
            <line className="rl-wire" x1="0" y1="0" x2="0" y2="15" />
            <g className="rl-seg rl-s2">
              <line className="rl-wire" x1="0" y1="15" x2="0" y2="30" />
              <g className="rl-seg rl-s3">
                <line className="rl-wire" x1="0" y1="30" x2="0" y2="44" />
                <path className="rl-light" fill="url(#rl-beam)" d="M-23 79L23 79L60 150L-60 150Z" />
                <rect className="rl-shade" x="-4" y="42" width="8" height="8" rx="1.2" />
                <path className="rl-shade" d="M-5 49L5 49L25 79L-25 79Z" />
                <path className="rl-shade-hi" d="M-5 49L-2 49L-19 79L-25 79Z" />
                <g className="rl-light">
                  <ellipse className="rl-halo" cx="0" cy="80" rx="19" ry="4" />
                  <rect className="rl-rim" x="-24" y="78" width="48" height="2.5" rx="1.2" />
                </g>
              </g>
            </g>
          </g>
        </svg>
      </div>
      <div className="rl-bar" aria-hidden>
        <i />
      </div>
      <p className="rl-text">
        <span>Chờ chút, món ngon sắp lên</span>
        <span className="rl-dots" />
      </p>
    </div>
  );
}
