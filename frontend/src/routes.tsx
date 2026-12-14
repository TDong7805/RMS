import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { LEGACY_MANAGER_PATHS, MANAGER_HOME } from '@/lib/paths';
import LoginPage from '@/pages/LoginPage';
import ChangePasswordPage from '@/pages/ChangePasswordPage';
import DashboardPage from '@/pages/DashboardPage';
import NotificationsPage from '@/pages/NotificationsPage';
import PlaceholderPage from '@/pages/PlaceholderPage';
import { PageLoader } from '@/components/common/PageLoader';

/* Trang đặt món của khách tải riêng (có thư viện chuyển động / tranh động), không làm nặng trang quản lý. */
const QrOrderPage = lazy(() => import('@/pages/goi-mon/QrOrderPage'));
/* Website khách hàng: tải riêng (phông, bộ màu riêng), người vào trang quản lý không phải tải phần này. */
const PublicLayout = lazy(() => import('@/features/public-site/PublicLayout'));
const SiteHomePage = lazy(() => import('@/pages/khach/HomePage'));
const SiteMenuPage = lazy(() => import('@/pages/khach/MenuPage'));
const SiteFlipMenuPage = lazy(() => import('@/pages/khach/FlipMenuPage'));
const SiteNotFoundPage = lazy(() => import('@/pages/khach/NotFoundPage'));
const SiteNewsPage = lazy(() => import('@/pages/khach/NewsPage'));
const SiteNewsDetailPage = lazy(() => import('@/pages/khach/NewsDetailPage'));
import ReservationsPage from '@/pages/ReservationsPage';
import ManagerReportsPage from '@/pages/ManagerReportsPage';
import ReservationFormPage from '@/pages/ReservationFormPage';
import TablesPage from '@/pages/TablesPage';
import DishesPage from '@/pages/DishesPage';
import DishFormPage from '@/pages/DishFormPage';
import SetMenuPage from '@/pages/SetMenuPage';
import SetFormPage from '@/pages/SetFormPage';
import MenuCategoriesPage from '@/pages/MenuCategoriesPage';
import MenuGroupsPage from '@/pages/MenuGroupsPage';
import ShiftsPage from '@/pages/ShiftsPage';
import FacesPage from '@/pages/FacesPage';
import PostsPage from '@/pages/PostsPage';
import PostFormPage from '@/pages/PostFormPage';
import AccountsPage from '@/pages/AccountsPage';
import AccountFormPage from '@/pages/AccountFormPage';
import ChatbotPage from '@/pages/ChatbotPage';
import AuditLogPage from '@/pages/AuditLogPage';
import SettingsPage from '@/pages/SettingsPage';
import IngredientsPage from '@/pages/kho/IngredientsPage';
import IngredientFormPage from '@/pages/kho/IngredientFormPage';
import IngredientDetailPage from '@/pages/kho/IngredientDetailPage';
import SuppliersPage from '@/pages/kho/SuppliersPage';
import SupplierFormPage from '@/pages/kho/SupplierFormPage';
import SupplierDetailPage from '@/pages/kho/SupplierDetailPage';
import PurchaseOrdersPage from '@/pages/kho/PurchaseOrdersPage';
import PurchaseOrderFormPage from '@/pages/kho/PurchaseOrderFormPage';
import PurchaseOrderDetailPage from '@/pages/kho/PurchaseOrderDetailPage';
import { ChooseWaitingPurchasePage, ReceivePage } from '@/pages/kho/ReceivePage';
import DirectReceiptPage from '@/pages/kho/DirectReceiptPage';
import { ReceiptDetailPage, ReceiptsPage } from '@/pages/kho/ReceiptsPage';
import { IssueDetailPage, IssueFormPage, IssuesPage } from '@/pages/kho/IssuesPage';
import { StocktakeApprovalDetailPage, StocktakeApprovalsPage, StocktakeDetailPage, StocktakesPage } from '@/pages/kho/StocktakesPage';
import { DebtDetailPage, DebtsPage } from '@/pages/kho/DebtsPage';
import WarehouseDashboardPage from '@/pages/kho/WarehouseDashboardPage';
import KitchenDisplayPage from '@/pages/bep/KitchenDisplayPage';
import StockCheckPage from '@/pages/bep/StockCheckPage';
import RecipesPage from '@/pages/bep/RecipesPage';
import FloorPage from '@/pages/thu-ngan/FloorPage';
import CashierOrderPage from '@/pages/thu-ngan/CashierOrderPage';
import OrdersPage from '@/pages/thu-ngan/OrdersPage';
import RequestsPage from '@/pages/thu-ngan/RequestsPage';
import InvoicesPage from '@/pages/thu-ngan/InvoicesPage';
import CashSessionPage from '@/pages/thu-ngan/CashSessionPage';
import AttendancePage from '@/pages/thu-ngan/AttendancePage';
import PayrollPage from '@/pages/thu-ngan/PayrollPage';
import PayrollDetailPage from '@/pages/thu-ngan/PayrollDetailPage';
import WaiterJobsPage from '@/pages/phuc-vu/WaiterJobsPage';
import WaiterFloorPage from '@/pages/phuc-vu/WaiterFloorPage';
import WaiterMenuPage from '@/pages/phuc-vu/WaiterMenuPage';
import WaiterNotificationsPage from '@/pages/phuc-vu/WaiterNotificationsPage';
import CashierNotificationsPage from '@/pages/thu-ngan/CashierNotificationsPage';
import { PortalHomePage, PortalNotificationsPage } from '@/pages/nhan-vien/PortalPages';
import { PORTAL_PATHS } from '@/features/self/StaffPortalShell';

/**
 * Định tuyến theo vai trò (backend: com.rms.auth.StaffAreas):
 *  - /dang-nhap               ai cũng vào được
 *  - /doi-mat-khau            đã đăng nhập (kể cả khi bị buộc đổi mật khẩu)
 *  - /thu-ngan, /bep, /kho    khu vực Thu ngân / Bếp / Kho (thu ngân, bếp: tài khoản màn hình chung)
 *  - /nhan-vien               Cổng nhân viên — tài khoản riêng thu ngân / bếp (chấm công, phiếu lương…; thu ngân thêm văn phòng)
 *  - /phuc-vu                 khu vực Nhân viên phục vụ (giao diện điện thoại)
 *  - /quan-ly/...             Quản lý nhà hàng (MANAGER_HOME trong lib/paths.ts)
 *  - /, /thuc-don, /tin-tuc   website khách hàng (công khai, PublicLayout); trang chủ dài một trang. Link cũ:
 *                             /gioi-thieu → /#gioi-thieu, /album → /, /lien-he → /#lien-he (chân trang),
 *                             /dat-ban → /#dat-ban (form đặt bàn cuối trang chủ; trang đặt bàn riêng đã bỏ 30/11);
 *                             đường dẫn lạ cũng hiện trang "không tìm thấy" của website. Nhân viên vào bằng /dang-nhap.
 * Thêm trang cho Thu ngân: đặt route con trong khối roles={['cashier']}, đường dẫn bắt đầu bằng /thu-ngan.
 */

/** /mon-an?x=1 → /quan-ly/mon-an?x=1 */
function LegacyManagerRedirect() {
  const location = useLocation();
  return <Navigate to={MANAGER_HOME + location.pathname + location.search + location.hash} replace />;
}

/** Đường cũ → đường mới, giữ ?query (vd. thông báo cũ /phuc-vu/yeu-cau?order=5 → /phuc-vu?order=5). */
function KeepQuery({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={to + location.search} replace />;
}

/**
 * Chờ tải một trang website: màn hình chờ nền than (nối tiếp màn hình chờ trước nếu có) + khoảng trống cao bằng màn hình
 * để chân trang (Liên hệ) không bị đẩy lên đầu trong lúc chờ.
 */
const SITE_WAIT = (
  <>
    <div className="min-h-[100svh]" aria-hidden />
    <PageLoader ground="coal" />
  </>
);
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/dang-nhap" element={<LoginPage />} />
      {/* Trang đặt món của khách tại bàn: mở bằng mã QR, không đăng nhập */}
      <Route path="/goi-mon/:token" element={<Suspense fallback={<PageLoader />}><QrOrderPage /></Suspense>} />

      <Route element={<RequireAuth allowPasswordChange />}>
        <Route path="/doi-mat-khau" element={<ChangePasswordPage />} />
      </Route>

      {/* Quầy thu ngân — chỉ tài khoản MÀN HÌNH CHUNG (vd. khu.thu.ngan), V30 / 27/11/2026 */}
      <Route element={<RequireAuth roles={['cashier']} kind="screen" />}>
        <Route path="/thu-ngan" element={<FloorPage />} />
        <Route path="/thu-ngan/don/:id" element={<CashierOrderPage />} />
        <Route path="/thu-ngan/thong-bao" element={<CashierNotificationsPage />} />
        <Route path="/thu-ngan/don-hang" element={<OrdersPage />} />
        <Route path="/thu-ngan/yeu-cau" element={<RequestsPage />} />
        <Route path="/thu-ngan/hoa-don" element={<InvoicesPage />} />
        <Route path="/thu-ngan/ket-ca" element={<CashSessionPage />} />
        <Route path="/thu-ngan/*" element={<PlaceholderPage title="Không tìm thấy trang" description="Đường dẫn không tồn tại trong khu Thu ngân." />} />
      </Route>
      {/* Đường cũ của Chấm công / Bảng lương → Cổng nhân viên (tài khoản riêng thu ngân) */}
      <Route element={<RequireAuth roles={['cashier']} kind="self" />}>
        <Route path="/thu-ngan/cham-cong" element={<Navigate to={PORTAL_PATHS.attendance} replace />} />
        <Route path="/thu-ngan/bang-luong" element={<Navigate to={PORTAL_PATHS.payroll} replace />} />
        <Route path="/nhan-vien/van-phong/cham-cong" element={<AttendancePage />} />
        <Route path="/nhan-vien/van-phong/bang-luong" element={<PayrollPage />} />
        <Route path="/nhan-vien/van-phong/bang-luong/:id" element={<PayrollDetailPage />} />
      </Route>
      {/* Cổng nhân viên — tài khoản RIÊNG của thu ngân / bếp, và kho (10/12/2026): chấm công, ca, lịch sử, phiếu lương, hồ sơ */}
      <Route element={<RequireAuth roles={['cashier', 'kitchen', 'warehouse', 'waiter']} kind="self" />}>
        <Route path="/nhan-vien" element={<PortalHomePage />} />
        <Route path="/nhan-vien/thong-bao" element={<PortalNotificationsPage />} />
        <Route path="/nhan-vien/*" element={<Navigate to="/nhan-vien" replace />} />
      </Route>
      <Route element={<RequireAuth roles={['waiter']} />}>
        {/* Nhân viên phục vụ — giao diện điện thoại, thanh tab dưới đáy (features/waiter/WaiterShell) */}
        {/* 11/12/2026 (lần 3): trang đầu = "Việc" (gộp Xác nhận + Món xong); "Của tôi" chuyển sang Cổng nhân viên. */}
        <Route path="/phuc-vu" element={<WaiterJobsPage />} />
        <Route path="/phuc-vu/so-do" element={<WaiterFloorPage />} />
        <Route path="/phuc-vu/yeu-cau" element={<KeepQuery to="/phuc-vu" />} />
        <Route path="/phuc-vu/mon-xong" element={<Navigate to="/phuc-vu" replace />} />
        <Route path="/phuc-vu/mang-mon" element={<Navigate to="/phuc-vu" replace />} />
        <Route path="/phuc-vu/thuc-don" element={<WaiterMenuPage />} />
        <Route path="/phuc-vu/goi-mon/:tableId" element={<WaiterMenuPage />} />
        <Route path="/phuc-vu/thong-bao" element={<WaiterNotificationsPage />} />
        <Route path="/phuc-vu/toi" element={<Navigate to="/nhan-vien" replace />} />
        <Route path="/phuc-vu/*" element={<Navigate to="/phuc-vu" replace />} />
      </Route>
      <Route element={<RequireAuth roles={['kitchen']} kind="screen" />}>
        {/* Màn hình bếp (KDS) — toàn màn hình; chỉ tài khoản MÀN HÌNH CHUNG (vd. khu.bep) */}
        <Route path="/bep" element={<KitchenDisplayPage />} />
        <Route path="/bep/nguyen-lieu" element={<StockCheckPage />} />
        <Route path="/bep/cong-thuc" element={<RecipesPage />} />
        <Route path="/bep/cong-thuc/:dishId" element={<RecipesPage />} />
        <Route path="/bep/*" element={<Navigate to="/bep" replace />} />
      </Route>
      <Route element={<RequireAuth roles={['warehouse']} />}>
        {/* Quản lý kho (DacTa_UC_QuanLyKho) — các mục chưa làm tạm hiện trang "đang hoàn thiện" */}
        <Route path="/kho" element={<WarehouseDashboardPage />} />
        <Route path="/kho/nguyen-lieu" element={<IngredientsPage />} />
        <Route path="/kho/nguyen-lieu/them" element={<IngredientFormPage />} />
        <Route path="/kho/nguyen-lieu/:id/sua" element={<IngredientFormPage />} />
        <Route path="/kho/nguyen-lieu/:id" element={<IngredientDetailPage />} />
        <Route path="/kho/nha-cung-cap" element={<SuppliersPage />} />
        <Route path="/kho/nha-cung-cap/them" element={<SupplierFormPage />} />
        <Route path="/kho/nha-cung-cap/:id/sua" element={<SupplierFormPage />} />
        <Route path="/kho/nha-cung-cap/:id" element={<SupplierDetailPage />} />
        <Route path="/kho/phieu-mua" element={<PurchaseOrdersPage />} />
        <Route path="/kho/phieu-mua/them" element={<PurchaseOrderFormPage />} />
        <Route path="/kho/phieu-mua/:id/sua" element={<PurchaseOrderFormPage />} />
        <Route path="/kho/phieu-mua/:id/nhan-hang" element={<ReceivePage />} />
        <Route path="/kho/phieu-mua/:id" element={<PurchaseOrderDetailPage />} />
        <Route path="/kho/nhap-kho" element={<ReceiptsPage />} />
        <Route path="/kho/nhap-kho/theo-phieu-mua" element={<ChooseWaitingPurchasePage />} />
        <Route path="/kho/nhap-kho/khong-phieu" element={<DirectReceiptPage />} />
        <Route path="/kho/nhap-kho/:id" element={<ReceiptDetailPage />} />
        <Route path="/kho/xuat-kho" element={<IssuesPage />} />
        <Route path="/kho/xuat-kho/them" element={<IssueFormPage />} />
        <Route path="/kho/xuat-kho/:id" element={<IssueDetailPage />} />
        <Route path="/kho/kiem-ke" element={<StocktakesPage />} />
        <Route path="/kho/kiem-ke/:id" element={<StocktakeDetailPage />} />
        <Route path="/kho/cong-no" element={<DebtsPage />} />
        <Route path="/kho/cong-no/:id" element={<DebtDetailPage />} />
        <Route path="/kho/thong-bao" element={<NotificationsPage />} />
        <Route path="/kho/*" element={<PlaceholderPage title="Không tìm thấy trang" description="Đường dẫn không tồn tại trong khu Kho." />} />
      </Route>

      <Route element={<RequireAuth roles={['manager']} />}>
        <Route path="/quan-ly" element={<DashboardPage />} />
        <Route path="/quan-ly/thong-bao" element={<NotificationsPage />} />

        {/* Kho — phần của Quản lý nhà hàng (UC-KHO-24, 25) */}
        <Route path="/quan-ly/kiem-ke" element={<StocktakeApprovalsPage />} />
        <Route path="/quan-ly/kiem-ke/:id" element={<StocktakeApprovalDetailPage />} />
        <Route path="/quan-ly/cong-no" element={<DebtsPage manager />} />
        <Route path="/quan-ly/cong-no/:id" element={<DebtDetailPage manager />} />

        {/* Quản lý đặt bàn */}
        <Route path="/quan-ly/so-lieu" element={<ManagerReportsPage />} />
        {/* #44: menu "Website → Nội dung trang" = tab Website của Cấu hình hệ thống. */}
        <Route path="/quan-ly/website" element={<Navigate to="/quan-ly/cai-dat?tab=website" replace />} />
        <Route path="/quan-ly/dat-ban/lich-su" element={<ReservationsPage />} />
        <Route path="/quan-ly/dat-ban/cap-nhat" element={<ReservationFormPage />} />

        {/* Quản lý khu vực bàn */}
        <Route path="/quan-ly/khu-vuc-ban" element={<TablesPage />} />

        {/* Quản lý món ăn */}
        <Route path="/quan-ly/mon-an" element={<DishesPage />} />
        <Route path="/quan-ly/mon-an/them" element={<DishFormPage />} />
        <Route path="/quan-ly/mon-an/set-menu" element={<SetMenuPage />} />
        <Route path="/quan-ly/mon-an/set-menu/them" element={<SetFormPage />} />
        <Route path="/quan-ly/mon-an/set-menu/:id/sua" element={<SetFormPage />} />
        <Route path="/quan-ly/mon-an/danh-muc" element={<MenuCategoriesPage />} />
        <Route path="/quan-ly/mon-an/nhom-mon" element={<MenuGroupsPage />} />
        <Route path="/quan-ly/mon-an/:id/sua" element={<DishFormPage />} />

        {/* Quản lý nhân viên */}
        <Route path="/quan-ly/nhan-vien/ca-lam" element={<ShiftsPage />} />
        <Route path="/quan-ly/nhan-vien/khuon-mat" element={<FacesPage />} />

        {/* Quản lý bài viết */}
        <Route path="/quan-ly/bai-viet" element={<PostsPage />} />
        <Route path="/quan-ly/bai-viet/them" element={<PostFormPage />} />
        <Route path="/quan-ly/bai-viet/:id/sua" element={<PostFormPage />} />

        {/* Quản lý tài khoản */}
        <Route path="/quan-ly/tai-khoan" element={<AccountsPage />} />
        <Route path="/quan-ly/tai-khoan/them" element={<AccountFormPage />} />
        <Route path="/quan-ly/tai-khoan/:id/sua" element={<AccountFormPage />} />

        {/* Hệ thống */}
        <Route path="/quan-ly/chatbot" element={<ChatbotPage />} />
        <Route path="/quan-ly/nhat-ky" element={<AuditLogPage />} />
        <Route path="/quan-ly/cai-dat" element={<SettingsPage />} />

        <Route
          path="/quan-ly/*"
          element={
            <PlaceholderPage
              title="Không tìm thấy trang"
              description="Đường dẫn không tồn tại trong hệ thống quản lý."
            />
          }
        />
      </Route>

      {/* Đường dẫn cũ của trang quản lý → /quan-ly/... (giữ bookmark, link cũ). */}
      {LEGACY_MANAGER_PATHS.map((path) => (
        <Route key={path} path={path} element={<LegacyManagerRedirect />} />
      ))}

      {/* Website khách hàng (công khai, không đăng nhập) — khung riêng PublicLayout, tải riêng như trang gọi món QR. */}
      <Route element={<Suspense fallback={<PageLoader ground="coal" />}><PublicLayout /></Suspense>}>
        <Route path="/" element={<Suspense fallback={SITE_WAIT}><SiteHomePage /></Suspense>} />
        {/* Trang chủ dài một trang (E1): link cũ chuyển về đúng mục ở trang chủ. */}
        <Route path="/gioi-thieu" element={<Navigate to="/#gioi-thieu" replace />} />
        {/* Thực đơn dạng sách lật trang; dạng danh sách cũ giữ ở /thuc-don/danh-sach để có thể quay lại */}
        <Route path="/thuc-don" element={<Suspense fallback={SITE_WAIT}><SiteFlipMenuPage /></Suspense>} />
        <Route path="/thuc-don/danh-sach" element={<Suspense fallback={SITE_WAIT}><SiteMenuPage /></Suspense>} />
        <Route path="/dat-ban" element={<Navigate to="/#dat-ban" replace />} />
        {/* Tin tức & Ưu đãi: bài đã xuất bản ở Quản lý bài viết */}
        <Route path="/tin-tuc" element={<Suspense fallback={SITE_WAIT}><SiteNewsPage /></Suspense>} />
        <Route path="/tin-tuc/:slug" element={<Suspense fallback={SITE_WAIT}><SiteNewsDetailPage /></Suspense>} />
        <Route path="/album" element={<Navigate to="/" replace />} />
        <Route path="/lien-he" element={<Navigate to="/#lien-he" replace />} />
        <Route path="*" element={<Suspense fallback={SITE_WAIT}><SiteNotFoundPage /></Suspense>} />
      </Route>
    </Routes>
  );
}

export default AppRoutes;
