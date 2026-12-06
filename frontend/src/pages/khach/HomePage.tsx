import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSiteData } from '@/features/public-site/parts';
import { scrollToSection } from '@/features/public-site/PublicLayout';
import { StageRaw } from '@/features/public-site/bep-than/StageRaw';
import { StageFire } from '@/features/public-site/bep-than/StageFire';
import { StagePlate } from '@/features/public-site/bep-than/StagePlate';
import { StageTable } from '@/features/public-site/bep-than/StageTable';
import { StageAbout } from '@/features/public-site/bep-than/StageAbout';
import { ProgressRail } from '@/features/public-site/bep-than/ProgressRail';

/** Mục mở được bằng /#mục (link cũ tới các mục đã bỏ thì ở đầu trang). */
const HASH_TARGETS = ['dat-ban', 'lien-he', 'gioi-thieu', 'chang-song', 'chang-lua', 'chang-dia'];

/**
 * Trang chủ website "Bếp than đêm": câu chuyện miếng bò khi lướt
 * Thịt sống → Lửa than → Ra đĩa → Giới thiệu quán → Bàn của bạn (form đặt bàn) → chân trang "Đến Royal Beef" (PublicLayout).
 * Nền đổi màu theo nhiệt độ; chữ và form luôn hiện, chỉ phần trang trí chuyển động.
 */
export default function HomePage() {
  const site = useSiteData();
  const { hash } = useLocation();

  useEffect(() => {
    const id = hash.replace('#', '');
    if (!HASH_TARGETS.includes(id)) return;
    let tries = 0;
    const t = window.setInterval(() => {
      if (scrollToSection(id) || ++tries > 20) window.clearInterval(t);
    }, 120);
    return () => window.clearInterval(t);
  }, [hash]);

  return (
    <div className="bt-root">
      <StageRaw site={site} />
      <div className="bt-blend" style={{ background: 'linear-gradient(var(--bt-coal), var(--bt-fire-a))' }} aria-hidden />
      <StageFire />
      {/* Lửa tàn dần vào phòng tối: chặng Ra đĩa mở đầu khi đèn còn tắt (màu nâu than phủ tối), rồi đèn bật. */}
      <div className="bt-blend" style={{ background: 'linear-gradient(#b23a14, #3a1a0e 55%, var(--bt-lamp-off))' }} aria-hidden />
      <StagePlate />
      <div className="bt-blend" style={{ background: 'linear-gradient(var(--bt-brown-b), var(--bt-ash))' }} aria-hidden />
      <StageAbout site={site} />
      <div className="bt-blend" style={{ background: 'linear-gradient(var(--bt-ash), var(--bt-smoke))' }} aria-hidden />
      <StageTable site={site} />
      <ProgressRail />
    </div>
  );
}
