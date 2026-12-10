import { useSearchParams } from 'react-router-dom';
import { NotificationsPanel } from '@/features/notifications/NotificationsPanel';
import { MY_TABS, MyInfo } from '@/features/self/MyInfo';
import { PortalDesktop } from '@/features/self/PortalDesktop';
import { PortalTodayBody, PortalWeekHero } from '@/features/self/PortalToday';
import { StaffPortalShell } from '@/features/self/StaffPortalShell';
import { useWide } from '@/features/self/dates';

/**
 * /nhan-vien — Cổng nhân viên của tài khoản riêng thu ngân / bếp / kho. Trang chủ "Tổng quan" (máy tính) hoặc "Hôm nay"
 * (điện thoại: dải tuần + dải giờ ca trong đầu trang). /nhan-vien?tab=shifts|history|payslips|profile: từng mục của tôi,
 * có dòng "Tổng quan › …" để quay lại.
 */
export function PortalHomePage() {
  const [params] = useSearchParams();
  const wide = useWide();
  const tab = params.get('tab');
  const sub = tab && tab !== 'clock' ? MY_TABS.find((t) => t.id === tab) : undefined;
  if (sub) {
    return (
      <StaffPortalShell crumb={sub.label} wide={sub.id === 'shifts'}>
        <MyInfo hideTabs />
      </StaffPortalShell>
    );
  }
  if (wide) {
    return (
      <StaffPortalShell>
        <PortalDesktop />
      </StaffPortalShell>
    );
  }
  return (
    <StaffPortalShell hero={<PortalWeekHero />}>
      <PortalTodayBody />
    </StaffPortalShell>
  );
}

/**
 * /nhan-vien/thong-bao — thông báo của tài khoản: việc riêng (khuôn mặt được duyệt…). Thu ngân / bếp: thông báo công việc về
 * màn hình chung. Kho dùng MỘT tài khoản cho cả khu Kho và Cổng nên thấy cả thông báo việc Kho ở đây (chủ dự án chốt 11/12).
 */
export function PortalNotificationsPage() {
  return (
    <StaffPortalShell crumb="Thông báo">
      <NotificationsPanel emptyText="Thông báo của bạn (vd. khuôn mặt được duyệt) sẽ hiện ở đây." />
    </StaffPortalShell>
  );
}
