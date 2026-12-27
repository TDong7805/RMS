import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useStaffShell } from '@/lib/staff-shell';
import { STAFF_ROLE_ORDER, STAFF_ROLES } from '@/lib/staff-roles';

/** Logo RB màu đỏ thương hiệu, giống menu trái khu Quản lý / Kho. */
export function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <span
        className="rm-display grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-[linear-gradient(140deg,#b3262e,#7a1419)] text-[18px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_8px_18px_-8px_rgba(226,88,43,0.6)]"
        aria-hidden
      >
        RB
      </span>
      <span className="min-w-0">
        <span className="rm-display block text-[21px] leading-6 text-[var(--text-primary)]">Royal Beef</span>
        <span className="block text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ember-text,var(--text-muted))]">Khu nhân viên</span>
      </span>
    </div>
  );
}

/**
 * Danh sách 5 khu làm việc, chỉ để đọc. Cố ý không có mũi tên, không đổi màu khi rê chuột,
 * để không bị nhầm là nút bấm (người kiểm thử từng thử bấm vào — lỗi CH-01).
 */
function RoleList({ compact = false }: { compact?: boolean }) {
  const line = 'border-[color-mix(in_srgb,var(--accent)_16%,transparent)]';
  return (
    <ul className={`border-t ${line}`}>
      {STAFF_ROLE_ORDER.map((id) => {
        const role = STAFF_ROLES[id];
        const Icon = role.icon;
        return (
          <li key={id} className={`flex gap-3.5 border-b ${line} ${compact ? 'py-3' : 'py-3.5'}`}>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-[var(--bg-surface)] text-[var(--accent)] shadow-[0_1px_2px_rgba(0,0,0,0.25)] ring-1 ring-[var(--border)]">
              <Icon size={18} strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <b className="text-[15px] font-bold text-[var(--text-primary)]">{role.name}</b>
              <p className="mt-0.5 text-[14px] leading-[1.5] text-[var(--text-secondary)]">{role.jobs}</p>
              <p className="mt-0.5 text-[12.5px] text-[var(--text-muted)]">Trang đầu sau khi đăng nhập: {role.destination}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Mảng bên phải (màn hình rộng ≥ 1024px): giới thiệu 5 khu làm việc. */
function RolesPanel() {
  return (
    <aside
      className="rm-auth-hero rm-dark-zone relative hidden min-w-0 flex-1 flex-col justify-center overflow-hidden px-9 py-10 lg:flex xl:px-14 xl:py-12"
      aria-labelledby="auth-roles-title"
    >
      <div className="relative z-[1] max-w-[620px]">
        <p className="rm-kicker">Royal Beef · Steakhouse</p>
        <h2
          id="auth-roles-title"
          className="rm-display mt-4 text-balance text-[44px] text-[var(--text-primary)] xl:text-[52px]"
        >
          Đăng nhập xong, bạn vào thẳng khu của mình.
        </h2>
        <p className="mt-3 max-w-[480px] text-[15.5px] leading-[1.6] text-[var(--text-secondary)]">
          Mỗi bộ phận có khu làm việc riêng, dùng chung một hệ thống.
        </p>
        <div className="mt-6">
          <RoleList />
        </div>
      </div>
    </aside>
  );
}

/** Màn hình hẹp (< 1024px): cùng danh sách đó, gập lại dưới form để form vẫn nằm trên cùng. */
function RolesFold() {
  return (
    <details className="group mx-auto mb-8 w-full max-w-[364px] rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] lg:hidden">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-3.5 text-[13.5px] font-semibold text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
        Các khu làm việc (5)
        <ChevronDown size={18} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="px-3.5 pb-3">
        <RoleList compact />
      </div>
    </details>
  );
}

/**
 * Bố cục trang đăng nhập / đổi mật khẩu: khung bo góc giữa màn hình (rộng tối đa 1200px),
 * form bên trái, mảng giới thiệu các khu bên phải. Màn hình hẹp (< 1024px): danh sách khu gập lại dưới form.
 * Luôn nền sáng, dùng bộ màu khu nhân viên.
 * Không có nút đổi sáng/tối, không có đường dẫn ra website.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  useStaffShell();

  return (
    <div data-theme="light" className="flex min-h-screen bg-[var(--bg-surface)] [color-scheme:light] lg:items-center lg:justify-center lg:bg-[var(--bg-page)] lg:p-8">
      <div className="flex w-full lg:min-h-[min(760px,calc(100vh-4rem))] lg:max-w-[1200px] lg:overflow-hidden lg:rounded-[18px] lg:border lg:border-[var(--border)] lg:shadow-[0_40px_80px_-40px_rgba(60,25,10,0.45)]">
        <main className="flex w-full flex-col bg-[var(--bg-surface)] p-6 lg:w-[420px] lg:shrink-0 lg:px-10 lg:py-7 xl:w-[460px] xl:px-12">
          <BrandMark />
          <div className="mx-auto flex w-full max-w-[364px] flex-1 flex-col justify-center py-12 lg:py-8">{children}</div>
          <RolesFold />
          <footer className="text-center text-[12.5px] text-[var(--text-muted)] lg:text-left">
            © {new Date().getFullYear()} Royal Beef · Hệ thống quản lý nhà hàng
          </footer>
        </main>
        <RolesPanel />
      </div>
    </div>
  );
}
