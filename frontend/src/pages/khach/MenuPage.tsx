import { useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { UtensilsCrossed } from 'lucide-react';
import { MenuView, type MenuFocus } from '@/features/public-site/menu/MenuView';
import { usePublicMenu } from '@/features/public-site/queries';
import { SiteEmpty, SiteError, SiteSkeleton, useSiteData } from '@/features/public-site/parts';
import { usePageTitle } from '@/features/public-site/usePageTitle';

const ALL = { keyword: '', categoryId: '' };

/**
 * /thuc-don — thực đơn cuộn dọc kiểu tạp chí (MenuView; thay sách lật 16/12/2026). Dữ liệu: GET /api/public/site/menu.
 * ?q=… (ô tìm ở thanh đầu trang) mở sẵn kết quả tìm; ?mon=<id món | g+id nhóm> / ?set=<id set> (chatbot website) cuộn tới món.
 */
export default function MenuPage() {
  usePageTitle('Thực đơn');
  const site = useSiteData();
  const [params] = useSearchParams();
  const menu = usePublicMenu(ALL);
  const location = useLocation();
  const mon = params.get('mon');
  const set = params.get('set');
  const focus = useMemo<MenuFocus | null>(
    () => (set ? { kind: 'set', id: set, nonce: location.key } : mon ? { kind: 'dish', id: mon, nonce: location.key } : null),
    [mon, set, location.key],
  );

  if (menu.isError) {
    return (
      <div className="site-container py-16">
        <SiteError onRetry={() => void menu.refetch()} retrying={menu.isFetching} />
      </div>
    );
  }
  if (!menu.data) {
    return (
      <div className="site-container py-16" aria-busy="true" aria-label="Đang tải thực đơn">
        <SiteSkeleton className="h-[50svh] w-full" />
      </div>
    );
  }
  if (!menu.data.totalItems && !menu.data.sets.length) {
    return (
      <div className="site-container py-16">
        <SiteEmpty icon={UtensilsCrossed} title="Thực đơn đang được cập nhật" description="Vui lòng quay lại sau hoặc gọi nhà hàng để được tư vấn món." />
      </div>
    );
  }
  return <MenuView menu={menu.data} site={site} focus={focus} />;
}
