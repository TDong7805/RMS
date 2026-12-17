import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { RequireAuth } from '@/components/auth/RequireAuth';
import { LEGACY_MANAGER_PATHS, MANAGER_HOME } from '@/lib/paths';
import { PageLoader } from '@/components/common/PageLoader';
import { PORTAL_PATHS } from '@/features/self/StaffPortalShell';

/**
 * Mọi trang tải lười (17/12/2026): trước đây ~70 trang nhân viên import thẳng nên dồn vào MỘT gói JS 1,8 MB (≈ 650 KB nén)
 * mà trang nào — kể cả website khách, trang gọi món QR — cũng phải tải và chạy trước khi hiện. Giờ mỗi trang một gói nhỏ,
 * tải khi mở; khung chờ chung là PageLoader (Suspense bao quanh Routes).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function named<M extends Record<string, any>, K extends keyof M>(loader: () => Promise<M>, name: K) {
  return lazy(() => loader().then((m) => ({ default: m[name] })));
}
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const ChangePasswordPage = lazy(() => import('@/pages/ChangePasswordPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const PlaceholderPage = lazy(() => import('@/pages/PlaceholderPage'));
const ReservationsPage = lazy(() => import('@/pages/ReservationsPage'));
const ManagerReportsPage = lazy(() => import('@/pages/ManagerReportsPage'));
const ReservationFormPage = lazy(() => import('@/pages/ReservationFormPage'));
const TablesPage = lazy(() => import('@/pages/TablesPage'));
const DishesPage = lazy(() => import('@/pages/DishesPage'));
const DishFormPage = lazy(() => import('@/pages/DishFormPage'));
const SetMenuPage = lazy(() => import('@/pages/SetMenuPage'));
const SetFormPage = lazy(() => import('@/pages/SetFormPage'));
const MenuCategoriesPage = lazy(() => import('@/pages/MenuCategoriesPage'));
const MenuGroupsPage = lazy(() => import('@/pages/MenuGroupsPage'));
const ShiftsPage = lazy(() => import('@/pages/ShiftsPage'));
const FacesPage = lazy(() => import('@/pages/FacesPage'));
const PostsPage = lazy(() => import('@/pages/PostsPage'));
const PostFormPage = lazy(() => import('@/pages/PostFormPage'));
const AccountsPage = lazy(() => import('@/pages/AccountsPage'));
const AccountFormPage = lazy(() => import('@/pages/AccountFormPage'));
const ChatbotPage = lazy(() => import('@/pages/ChatbotPage'));
const AuditLogPage = lazy(() => import('@/pages/AuditLogPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const IngredientsPage = lazy(() => import('@/pages/kho/IngredientsPage'));
const IngredientFormPage = lazy(() => import('@/pages/kho/IngredientFormPage'));
const IngredientDetailPage = lazy(() => import('@/pages/kho/IngredientDetailPage'));
const SuppliersPage = lazy(() => import('@/pages/kho/SuppliersPage'));
const SupplierFormPage = lazy(() => import('@/pages/kho/SupplierFormPage'));
const SupplierDetailPage = lazy(() => import('@/pages/kho/SupplierDetailPage'));
const PurchaseOrdersPage = lazy(() => import('@/pages/kho/PurchaseOrdersPage'));
const PurchaseOrderFormPage = lazy(() => import('@/pages/kho/PurchaseOrderFormPage'));
const PurchaseOrderDetailPage = lazy(() => import('@/pages/kho/PurchaseOrderDetailPage'));
const ChooseWaitingPurchasePage = named(() => import('@/pages/kho/ReceivePage'), 'ChooseWaitingPurchasePage');
const ReceivePage = named(() => import('@/pages/kho/ReceivePage'), 'ReceivePage');
const DirectReceiptPage = lazy(() => import('@/pages/kho/DirectReceiptPage'));
const ReceiptDetailPage = named(() => import('@/pages/kho/ReceiptsPage'), 'ReceiptDetailPage');
const ReceiptsPage = named(() => import('@/pages/kho/ReceiptsPage'), 'ReceiptsPage');
const IssueDetailPage = named(() => import('@/pages/kho/IssuesPage'), 'IssueDetailPage');
const IssueFormPage = named(() => import('@/pages/kho/IssuesPage'), 'IssueFormPage');
const IssuesPage = named(() => import('@/pages/kho/IssuesPage'), 'IssuesPage');
const StocktakeApprovalDetailPage = named(() => import('@/pages/kho/StocktakesPage'), 'StocktakeApprovalDetailPage');
const StocktakeApprovalsPage = named(() => import('@/pages/kho/StocktakesPage'), 'StocktakeApprovalsPage');
const StocktakeDetailPage = named(() => import('@/pages/kho/StocktakesPage'), 'StocktakeDetailPage');
const StocktakesPage = named(() => import('@/pages/kho/StocktakesPage'), 'StocktakesPage');
const DebtDetailPage = named(() => import('@/pages/kho/DebtsPage'), 'DebtDetailPage');
const DebtsPage = named(() => import('@/pages/kho/DebtsPage'), 'DebtsPage');
const WarehouseDashboardPage = lazy(() => import('@/pages/kho/WarehouseDashboardPage'));
const KitchenDisplayPage = lazy(() => import('@/pages/bep/KitchenDisplayPage'));
const StockCheckPage = lazy(() => import('@/pages/bep/StockCheckPage'));
const RecipesPage = lazy(() => import('@/pages/bep/RecipesPage'));
const FloorPage = lazy(() => import('@/pages/thu-ngan/FloorPage'));
const CashierOrderPage = lazy(() => import('@/pages/thu-ngan/CashierOrderPage'));
const OrdersPage = lazy(() => import('@/pages/thu-ngan/OrdersPage'));
const RequestsPage = lazy(() => import('@/pages/thu-ngan/RequestsPage'));
const InvoicesPage = lazy(() => import('@/pages/thu-ngan/InvoicesPage'));
const CashSessionPage = lazy(() => import('@/pages/thu-ngan/CashSessionPage'));
const AttendancePage = lazy(() => import('@/pages/thu-ngan/AttendancePage'));
const PayrollPage = lazy(() => import('@/pages/thu-ngan/PayrollPage'));
const PayrollDetailPage = lazy(() => import('@/pages/thu-ngan/PayrollDetailPage'));
const WaiterJobsPage = lazy(() => import('@/pages/phuc-vu/WaiterJobsPage'));
const WaiterFloorPage = lazy(() => import('@/pages/phuc-vu/WaiterFloorPage'));
const WaiterMenuPage = lazy(() => import('@/pages/phuc-vu/WaiterMenuPage'));
const WaiterNotificationsPage = lazy(() => import('@/pages/phuc-vu/WaiterNotificationsPage'));
const CashierNotificationsPage = lazy(() => import('@/pages/thu-ngan/CashierNotificationsPage'));
const PortalHomePage = named(() => import('@/pages/nhan-vien/PortalPages'), 'PortalHomePage');
const PortalNotificationsPage = named(() => import('@/pages/nhan-vien/PortalPages'), 'PortalNotificationsPage');
/* Trang đặt món của khách tải riêng (có thư viện chuyển động / tranh động), không làm nặng trang quản lý. */
const QrOrderPage = lazy(() => import('@/pages/goi-mon/QrOrderPage'));
/* Website khách hàng: tải riêng (phông, bộ màu riêng), người vào trang quản lý không phải tải phần này. */
const PublicLayout = lazy(() => import('@/features/public-site/PublicLayout'));
const SiteHomePage = lazy(() => import('@/pages/khach/HomePage'));
const SiteMenuPage = lazy(() => import('@/pages/khach/MenuPage'));
const SiteNotFoundPage = lazy(() => import('@/pages/khach/NotFoundPage'));
const SiteNewsPage = lazy(() => import('@/pages/khach/NewsPage'));
const SiteNewsDetailPage = lazy(() => import('@/pages/khach/NewsDetailPage'));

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

/** /thuc-don/danh-sach?q=x → /thuc-don?q=x (dạng danh sách cũ đã gộp vào trang thực đơn mới) */
function LegacyMenuListRedirect() {
  const location = useLocation();
  return <Navigate to={'/thuc-don' + location.search} replace />;
}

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
    <Suspense fallback={<PageLoader />}>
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
        {/* Thực đơn cuộn dọc kiểu tạp chí (sách lật đã bỏ 16/12/2026); link cũ /thuc-don/danh-sach về /thuc-don */}
        <Route path="/thuc-don" element={<Suspense fallback={SITE_WAIT}><SiteMenuPage /></Suspense>} />
        <Route path="/thuc-don/danh-sach" element={<LegacyMenuListRedirect />} />
        <Route path="/dat-ban" element={<Navigate to="/#dat-ban" replace />} />
        {/* Tin tức & Ưu đãi: bài đã xuất bản ở Quản lý bài viết */}
        <Route path="/tin-tuc" element={<Suspense fallback={SITE_WAIT}><SiteNewsPage /></Suspense>} />
        <Route path="/tin-tuc/:slug" element={<Suspense fallback={SITE_WAIT}><SiteNewsDetailPage /></Suspense>} />
        <Route path="/album" element={<Navigate to="/" replace />} />
        <Route path="/lien-he" element={<Navigate to="/#lien-he" replace />} />
        <Route path="*" element={<Suspense fallback={SITE_WAIT}><SiteNotFoundPage /></Suspense>} />
      </Route>
    </Routes>
    </Suspense>
  );
}

export default AppRoutes;
