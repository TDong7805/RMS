import { cashierMenuGroups, menuGroups, warehouseMenuGroups } from '@/lib/nav-menu';
import type { AreaKey } from '@/lib/areas';
import type { MenuResponse } from '@/types';

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Menu bên trái theo khu, lấy từ cấu hình cố định lib/nav-menu.ts. Nếu sau này cần menu theo quyền từng tài khoản:
 * thay thân hàm bằng gọi API GET /api/menu, giữ nguyên kiểu trả về MenuResponse (khi đó tham số area không còn cần).
 */
export async function getMenu(area: AreaKey = 'manager'): Promise<MenuResponse> {
  await delay(120);
  return { groups: area === 'warehouse' ? warehouseMenuGroups : area === 'cashier' ? cashierMenuGroups : menuGroups };
}
