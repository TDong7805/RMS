import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Pause, Play } from 'lucide-react';
import { useReveal } from '../motion';

/** Video giới thiệu (tools/video-gioi-thieu): có video quay thật thì chép đè hai file này, giữ tên. */
export const HOME_VIDEO = { src: '/videos/nha-hang.webm', poster: '/videos/nha-hang-poster.jpg' };

/**
 * Khối video giữa trang chủ (17/12/2026, bỏ hiệu ứng khung nở to theo thao tác cuộn): nền than, khung video 16:9 cỡ cố định
 * có viền đồng lệch ở bên trái, chữ giới thiệu + nút Đặt bàn bên phải (điện thoại: video trên, chữ dưới).
 * Cuộn tới thì viền đồng tự vẽ ra và video hiện bằng màn kéo, một lần; video không bị phóng / thu.
 * Video tắt tiếng, tự phát và lặp lại; chỉ phát khi khối đang hiện trên màn hình. Có nút tạm dừng (nội dung chuyển động
 * > 5 giây phải dừng được). Trình duyệt không phát được WebM thì hiện ảnh poster.
 */
export function HomeVideo() {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const reveal = useReveal<HTMLElement>();
  const [paused, setPaused] = useState(false);
  const userPaused = useRef(false);

  // Chỉ phát khi khung đang hiện (đỡ tốn CPU / pin khi cuộn qua chỗ khác); khách đã bấm dừng thì không tự phát lại.
  useEffect(() => {
    const el = box.current;
    const v = video.current;
    if (!el || !v) return;
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !userPaused.current) void v.play().catch(() => undefined);
      else v.pause();
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      userPaused.current = false;
      void v.play().catch(() => undefined);
    } else {
      userPaused.current = true;
      v.pause();
    }
  };

  return (
    <section ref={reveal} className="rb-film site-section" aria-labelledby="rb-film-title">
      <div className="site-container rb-film-grid">
        <div ref={box} className="rb-reveal rb-frame rb-film-frame">
          <div className="rb-frame-mask">
            <video
              ref={video}
              className="rb-film-video"
              src={HOME_VIDEO.src}
              poster={HOME_VIDEO.poster}
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
            />
          </div>
          <button type="button" className="rb-film-toggle" onClick={toggle} aria-label={paused ? 'Phát video' : 'Tạm dừng video'}>
            {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
          </button>
        </div>

        <div>
          <p className="site-eyebrow is-dark">Bếp của chúng tôi</p>
          <h2 id="rb-film-title" className="site-display mt-5 text-[clamp(34px,3.6vw,56px)] text-[var(--site-on-dark)]">
            Lửa đủ nóng, <em>thịt đủ ngon</em>
          </h2>
          <p className="site-copy mt-5 max-w-[44ch] text-[var(--site-on-dark-muted)]">
            Từng miếng bò được nướng trực tiếp trên than hồng, giữ trọn vị ngọt và mùi khói đặc trưng. Một bữa tối ấm cúng,
            phục vụ chu đáo từ món đầu tới món cuối.
          </p>
          <Link to="/#dat-ban" className="site-btn site-btn-gold mt-8">
            <CalendarDays size={16} aria-hidden /> Đặt bàn
          </Link>
        </div>
      </div>
    </section>
  );
}
