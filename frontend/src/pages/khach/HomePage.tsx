import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSiteData } from '@/features/public-site/parts';
import { scrollToSection } from '@/features/public-site/PublicLayout';
import { HomeHero } from '@/features/public-site/home/HomeHero';
import { HomeAbout } from '@/features/public-site/home/HomeAbout';
import { HomeSignatures } from '@/features/public-site/home/HomeSignatures';
import { HomeNews } from '@/features/public-site/home/HomeNews';
import { HomeReservation } from '@/features/public-site/home/HomeReservation';
import { HomeVideo } from '@/features/public-site/home/HomeVideo';
import { Intro } from '@/features/public-site/home/Intro';
import { usePageTitle } from '@/features/public-site/usePageTitle';

/** Mục mở được bằng /#mục (link cũ tới các chặng "Bếp than đêm" đã bỏ thì ở đầu trang). */
const HASH_TARGETS = ['dat-ban', 'lien-he', 'gioi-thieu', 'mon-dac-trung'];

/**
 * Trang chủ website, phong cách "Steakhouse sang trọng" (16/12/2026):
 * Màn mở đầu (mỗi phiên một lần) → Đầu trang (ảnh banner) → Giới thiệu → Chữ zoom "Than hồng" → Món đặc trưng (băng trượt
 * ngang) + set menu → Tin tức → Đặt bàn → chân trang (PublicLayout).
 * Nền xen kẽ than thẫm / ngà; chữ và form luôn hiện, chỉ ảnh và thẻ hiện dần khi cuộn tới.
 */
export default function HomePage() {
  usePageTitle();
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
    <>
      {/* Mở thẳng tới một mục (/#dat-ban…) thì bỏ màn mở đầu. */}
      {hash ? null : <Intro name={site.brand.name} slogan={site.brand.slogan.trim()} />}
      <HomeHero site={site} />
      <HomeAbout site={site} />
      <HomeVideo />
      <HomeSignatures />
      <HomeNews />
      <HomeReservation site={site} />
    </>
  );
}
