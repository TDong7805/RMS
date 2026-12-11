import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { useStaffShell } from '@/lib/staff-shell';
import { STAFF_ROLE_ORDER, STAFF_ROLES } from '@/lib/staff-roles';

/** Logo RB màu đỏ thương hiệu, giống menu trái khu Quản lý / Kho. */
export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-[var(--brand)] text-[15px] font-extrabold text-[var(--brand-contrast)]"
        aria-hidden
      >
        RB
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-bold leading-5 text-[var(--text-primary)]">Royal Beef</span>
        <span className="block text-[13px] text-[var(--text-muted)]">Khu nhân viên</span>
      </span>
    </div>
  );
}

/** Mảng bên phải: giới thiệu 5 vị trí, chỉ để đọc (hệ thống tự đưa vào đúng khu theo tài khoản). */
function RolesPanel() {
  return (
    <aside
      className="rm-auth-hero relative hidden min-w-0 flex-1 flex-col justify-center px-9 py-10 lg:flex xl:px-14 xl:py-12"
      aria-labelledby="auth-roles-title"
    >
      <div className="max-w-[620px]">
        <h2
          id="auth-roles-title"
          className="text-balance text-[30px] font-extrabold leading-[1.18] tracking-[-0.02em] text-[var(--text-primary)] xl:text-[34px]"
        >
          Đăng nhập xong, bạn vào thẳng khu của mình.
        </h2>
        <p className="mt-3 max-w-[480px] text-[15.5px] leading-[1.6] text-[var(--text-secondary)]">
          Mỗi bộ phận có khu làm việc riêng, dùng chung một hệ thống.
        </p>
        <ul className="mt-8 border-t border-[color-mix(in_srgb,var(--accent)_16%,transparent)]">
          {STAFF_ROLE_ORDER.map((id) => {
            const role = STAFF_ROLES[id];
            const Icon = role.icon;
            return (
              <li
                key={id}
                className="flex gap-3.5 border-b border-[color-mix(in_srgb,var(--accent)_16%,transparent)] py-3.5"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[var(--bg-surface)] text-[var(--accent)] shadow-[0_1px_2px_rgba(28,34,51,0.08)]">
                  <Icon size={18} strokeWidth={1.75} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="text-[15px] font-bold text-[var(--text-primary)]">{role.name}</b>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-[var(--accent)]">
                      <ArrowRight size={16} strokeWidth={1.75} className="self-center" aria-hidden />
                      <span className="sr-only">Vào: </span>
                      {role.destination}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[14px] leading-[1.5] text-[var(--text-secondary)]">{role.jobs}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}

/**
 * Bố cục trang đăng nhập / đổi mật khẩu: khung bo góc giữa màn hình (rộng tối đa 1200px),
 * form bên trái, mảng giới thiệu các vị trí bên phải. Màn hình hẹp (< 1024px) chỉ còn form.
 * Dùng bộ màu khu nhân viên (chàm, luôn nền sáng); không có nút đổi sáng/tối, không có đường dẫn ra website.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  useStaffShell();

  return (
    <div data-theme="light" className="flex min-h-screen bg-[var(--bg-surface)] [color-scheme:light] lg:items-center lg:justify-center lg:bg-[var(--bg-page)] lg:p-8">
      <div className="flex w-full lg:min-h-[min(760px,calc(100vh-4rem))] lg:max-w-[1200px] lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-[var(--border)] lg:shadow-[0_24px_48px_-32px_rgba(28,34,51,0.35)]">
        <main className="flex w-full flex-col bg-[var(--bg-surface)] p-6 lg:w-[420px] lg:shrink-0 lg:px-10 lg:py-7 xl:w-[460px] xl:px-12">
          <BrandMark />
          <div className="mx-auto flex w-full max-w-[364px] flex-1 flex-col justify-center py-12 lg:py-8">{children}</div>
          <footer className="text-center text-[12.5px] text-[var(--text-muted)] lg:text-left">
            © {new Date().getFullYear()} Royal Beef · Hệ thống quản lý nhà hàng
          </footer>
        </main>
        <RolesPanel />
      </div>
    </div>
  );
}
