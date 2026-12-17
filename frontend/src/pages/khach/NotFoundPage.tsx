import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { GoldDust } from '@/features/public-site/home/effects';
import { usePageTitle } from '@/features/public-site/usePageTitle';

/** Đường dẫn không tồn tại (kể cả gõ nhầm) → màn than thẫm trong khung website, có nút về trang chủ và xem thực đơn. */
export default function NotFoundPage() {
  usePageTitle('Không tìm thấy trang');
  return (
    <section className="site-ph relative overflow-hidden text-[var(--site-on-dark)]">
      <GoldDust density={8} />
      <div className="site-container relative z-[2] flex min-h-[72svh] flex-col items-center justify-center py-24 text-center">
        <p className="site-display rb-404 text-[clamp(120px,22vw,300px)] leading-[0.9] text-[var(--site-gold)]" aria-hidden>404</p>
        <div className="site-ornament mt-4 w-fit" aria-hidden><i /></div>
        <h1 className="site-display mt-8 text-[clamp(32px,3.6vw,48px)]">Không tìm thấy trang này</h1>
        <p className="site-copy mt-3 text-[var(--site-on-dark-muted)]">Đường dẫn có thể đã đổi hoặc không còn nữa.</p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to="/" className="site-btn site-btn-gold">Về trang chủ</Link>
          <Link to="/thuc-don" className="site-btn site-btn-line">Xem thực đơn <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </div>
    </section>
  );
}
