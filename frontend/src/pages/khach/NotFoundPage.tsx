import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/** Đường dẫn không tồn tại (kể cả gõ nhầm) → màn than trong khung website, có nút về trang chủ và xem thực đơn. */
export default function NotFoundPage() {
  return (
    <section className="bg-[var(--bt-coal)] text-[var(--bt-on-coal)]">
      <div className="mx-auto flex min-h-[70svh] max-w-[1440px] flex-col justify-center px-5 py-20 md:px-14">
        <p className="bt-display text-[clamp(120px,24vw,360px)] leading-[0.85] text-[var(--bt-fire-a)]" aria-hidden>404</p>
        <h1 className="mt-6 text-[clamp(24px,2.6vw,36px)] font-semibold">Không tìm thấy trang này</h1>
        <p className="bt-copy mt-3 text-[var(--bt-on-coal-muted)]">Đường dẫn có thể đã đổi hoặc không còn nữa.</p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link to="/" className="bt-btn bt-btn-line">Về trang chủ</Link>
          <Link to="/thuc-don" className="bt-btn bt-btn-line">Xem thực đơn <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}
