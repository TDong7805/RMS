import { SearchX } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { useLocation, useNavigate } from 'react-router-dom';
import { AREA_HOME, areaFromPath } from '@/lib/areas';

export interface PlaceholderPageProps {
  title: string;
  parent?: string;
  description?: string;
}

/** Trang báo "không tìm thấy" trong khu Quản lý / Kho / Thu ngân (đường dẫn gõ sai hoặc đã đổi). */
export function PlaceholderPage({ title, parent, description }: PlaceholderPageProps) {
  const navigate = useNavigate();
  const area = areaFromPath(useLocation().pathname);
  const home = AREA_HOME[area];

  return (
    <AppShell meta={{ label: title, parent }}>
      <div className="min-w-0 space-y-4">
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-bold leading-tight tracking-[-0.02em] text-[var(--text-primary)] sm:text-[30px]">
            {title}
          </h1>
          {description && <p className="mt-1 text-[14px] text-[var(--text-secondary)]">{description}</p>}
        </div>

        <Card padded>
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <span
              className="grid h-12 w-12 place-items-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]"
              aria-hidden
            >
              <SearchX size={22} strokeWidth={1.75} />
            </span>
            <div className="max-w-[440px]">
              <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                Đường dẫn có thể đã đổi hoặc bị gõ sai
              </p>
              <p className="mt-1 text-[13px] leading-5 text-[var(--text-muted)]">
                Chọn mục cần mở ở menu bên trái, hoặc quay về trang chính của khu.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate(home)}>
              {area === 'cashier' ? 'Về sơ đồ bàn' : 'Về Tổng quan'}
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}

export default PlaceholderPage;
