import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const KEY = 'rb-intro-seen';
const LENGTH = 2600;

/**
 * Màn mở đầu điện ảnh của trang chủ (mỗi phiên trình duyệt một lần): nền than thẫm, vạch cam kéo ra từ giữa, tên quán hiện
 * từng chữ cái (giãn chữ dần), khẩu hiệu nghiêng, rồi màn tách đôi lên / xuống để lộ đầu trang.
 * Bấm, chạm hoặc nhấn phím bất kỳ để bỏ qua. Trình đọc màn hình bỏ qua lớp này (nội dung trang đã có sẵn bên dưới).
 */
export function Intro({ name, slogan }: { name: string; slogan: string }) {
  const [phase, setPhase] = useState<'show' | 'open' | 'done'>(() => {
    try {
      return sessionStorage.getItem(KEY) ? 'done' : 'show';
    } catch {
      return 'done';
    }
  });

  useEffect(() => {
    if (phase !== 'show') return;
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* chế độ riêng tư: bỏ qua */
    }
    const skip = () => setPhase('open');
    const t = window.setTimeout(skip, LENGTH);
    window.addEventListener('keydown', skip, { once: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', skip);
    };
  }, [phase]);

  useEffect(() => {
    if (phase !== 'open') return;
    const t = window.setTimeout(() => setPhase('done'), 1100);
    return () => window.clearTimeout(t);
  }, [phase]);

  if (phase === 'done') return null;
  const letters = Array.from(name.toUpperCase());
  // Gắn thẳng vào .site-root (thoát khỏi khung trang có animation → không bị thanh đầu trang đè lên).
  const host = document.querySelector('.site-root') ?? document.body;
  return createPortal(
    <div className="rb-intro" data-phase={phase} aria-hidden onClick={() => setPhase('open')}>
      <div className="rb-intro-half rb-intro-top" />
      <div className="rb-intro-half rb-intro-bottom" />
      <div className="rb-intro-content">
        <p className="rb-intro-name">
          {letters.map((ch, i) => (
            <span key={i} style={{ animationDelay: `${300 + i * 60}ms` }}>
              {ch === ' ' ? ' ' : ch}
            </span>
          ))}
        </p>
        <span className="rb-intro-line" />
        {slogan ? <p className="rb-intro-slogan">{slogan}</p> : null}
      </div>
    </div>,
    host,
  );
}
