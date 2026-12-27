import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Ban, BookOpen, ChefHat, ClipboardList, LogOut, Menu, PackageSearch, Settings, X } from 'lucide-react';
import { useAuth, useLogout } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { useKdsSettings } from './kdsSettings';
import './kds-theme.css';

/*
 * Khung các trang phụ của Bếp (Kiểm tra nguyên liệu, Công thức): cùng bộ màu với màn hình bếp (sáng / tối theo cài đặt của máy),
 * cùng nút ☰ như màn chính (D13) — mọi chuyển trang / đăng xuất nằm trong menu, đăng xuất có hỏi lại.
 */

export function KitchenShell({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  const { data: user } = useAuth();
  const navigate = useNavigate();
  const [settings] = useKdsSettings();
  const [menu, setMenu] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  return (
    <div className="kds flex min-h-dvh flex-col" data-kds-mode={settings.mode}>
      <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-3 bg-[var(--k-bar)] px-3 py-2 text-[var(--k-on-bar)] shadow-[inset_0_-2px_0_#e2582b]">
        <KitchenMenuButton onClick={() => setMenu(true)} />
        <KitchenBrand onBar />
        <span className="hidden h-6 w-px bg-[var(--k-bar-fill-2)] sm:block" aria-hidden />
        <h1 className="rm-display min-w-0 flex-1 truncate text-[24px] text-[var(--k-on-bar)]">{title}</h1>
        <div className="flex items-center gap-2">
          {actions}
          <button type="button" onClick={() => navigate('/bep')} className={kBarBtn} title="Về màn hình nhận món">
            <ClipboardList size={18} aria-hidden />Về màn bếp
          </button>
        </div>
      </header>
      <main className="flex-1 p-4">{children}</main>
      {menu ? <KitchenMenu userName={user?.fullName ?? ''} onClose={() => setMenu(false)} onLogout={() => { setMenu(false); setConfirmLogout(true); }} /> : null}
      {confirmLogout ? <KitchenLogoutDialog onClose={() => setConfirmLogout(false)} /> : null}
    </div>
  );
}

/**
 * Logo Bếp. `onBar` = đặt trên thanh nền than (ô đỏ rượu, hình trắng).
 * Trên thanh, logo là thẻ <a href="/bep"> thường (không dùng router): bấm vào tải lại hẳn màn hình bếp.
 */
export function KitchenBrand({ children, onBar }: { children?: ReactNode; onBar?: boolean }) {
  const inner = (
    <>
      <span className={cn('grid h-9 w-9 place-items-center rounded-lg', onBar ? 'bg-[linear-gradient(140deg,#b3262e,#7a1419)] text-white shadow-[0_6px_16px_-6px_rgba(226,88,43,0.55)]' : 'bg-[var(--k-brand)] text-[var(--k-on-brand)]')}><ChefHat size={20} aria-hidden /></span>
      <span className="rm-display text-[24px]">Bếp</span>
      {children}
    </>
  );
  if (!onBar) return <div className="flex items-center gap-2">{inner}</div>;
  return (
    <a href="/bep" title="Về trang đầu" aria-label="Bếp — về màn hình nhận món" className="flex shrink-0 items-center gap-2 rounded-lg transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
      {inner}
    </a>
  );
}

export function KitchenMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Mở menu" title="Menu" onClick={onClick} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--k-bar-fill)] text-[var(--k-on-bar)] hover:bg-[var(--k-bar-fill-2)]">
      <Menu size={22} aria-hidden />
    </button>
  );
}

/**
 * Menu ☰ của bếp: Màn hình bếp · Kiểm tra nguyên liệu · Công thức; trên màn chính thêm Món tạm hết, Cài đặt màn hình.
 * Cuối menu: người đang đăng nhập + Đăng xuất (bấm thì hỏi lại — onLogout mở hộp xác nhận).
 */
export function KitchenMenu({ userName, soldOutCount = 0, onClose, onSoldOut, onSettings, onLogout }: {
  userName: string;
  soldOutCount?: number;
  onClose: () => void;
  onSoldOut?: () => void;
  onSettings?: () => void;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-[16px] font-semibold hover:bg-[var(--k-fill)]';
  const page = (to: string, label: string, Icon: typeof BookOpen) => {
    const active = to === '/bep' ? pathname === '/bep' : pathname.startsWith(to);
    return (
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        className={cn(item, active && 'bg-[var(--k-fill-2)]')}
        onClick={() => { onClose(); if (!active) navigate(to); }}
      >
        <Icon size={20} className="text-[var(--k-muted)]" aria-hidden />{label}
      </button>
    );
  };
  return (
    <div className="fixed inset-0 z-40 flex" role="dialog" aria-label="Menu bếp">
      <button type="button" tabIndex={-1} aria-hidden className="absolute inset-0 cursor-default bg-[var(--k-overlay)]" onClick={onClose} />
      <nav className="relative flex h-full w-full max-w-[320px] flex-col bg-[var(--k-surface)] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--k-line)] px-3 py-3">
          <KitchenBrand />
          <button type="button" aria-label="Đóng menu" onClick={onClose} className={cn(kIconBtn, 'ml-auto')}><X size={18} aria-hidden /></button>
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {page('/bep', 'Màn hình bếp', ClipboardList)}
          {page('/bep/nguyen-lieu', 'Kiểm tra nguyên liệu', PackageSearch)}
          {page('/bep/cong-thuc', 'Công thức', BookOpen)}
          {onSoldOut || onSettings ? <div className="my-2 h-px bg-[var(--k-line)]" /> : null}
          {onSoldOut ? (
            <button type="button" className={item} onClick={onSoldOut}>
              <Ban size={20} className="text-[var(--k-muted)]" aria-hidden />Món tạm hết
              {soldOutCount ? <span className="ml-auto rounded-full bg-[var(--k-danger)] px-2 font-mono text-[13px] text-[var(--k-danger-contrast)]">{soldOutCount}</span> : null}
            </button>
          ) : null}
          {onSettings ? <button type="button" className={item} onClick={onSettings}><Settings size={20} className="text-[var(--k-muted)]" aria-hidden />Cài đặt màn hình</button> : null}
        </div>
        <div className="border-t border-[var(--k-line)] p-2">
          {userName ? <p className="px-3 pb-1 pt-1 text-[13px] text-[var(--k-muted)]">Đang đăng nhập: <b className="text-[var(--k-text)]">{userName}</b></p> : null}
          <button type="button" className={cn(item, 'text-[var(--k-danger)] hover:bg-[var(--k-danger-soft)]')} onClick={onLogout}><LogOut size={20} aria-hidden />Đăng xuất</button>
        </div>
      </nav>
    </div>
  );
}

export function KitchenLogoutDialog({ onClose }: { onClose: () => void }) {
  const logout = useLogout();
  return (
    <KitchenDialog
      title="Đăng xuất khỏi màn hình bếp?"
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={kBtnGhost}>Ở lại</button>
        <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()} className={`${kBtn} bg-[var(--k-danger)] text-[var(--k-danger-contrast)]`}><LogOut size={16} aria-hidden />Đăng xuất</button>
      </>}
    >
      Màn hình sẽ về trang đăng nhập và ngừng nhận món mới cho tới khi đăng nhập lại.
    </KitchenDialog>
  );
}

/* ---------------------------------------------------------------- Ô nhập / nút / hộp thoại theo bộ màu bếp */

/* audit 11/12: ô nhập / nút cao 44px (màn cảm ứng), ô nhập có viền focus rõ khi dùng bàn phím. */
export const kInput =
  'min-h-11 rounded-lg border border-[var(--k-line-strong)] bg-[var(--k-surface)] px-3 py-2 text-[15px] text-[var(--k-text)] outline-none placeholder:text-[var(--k-muted)] focus-visible:border-[var(--k-brand)] focus-visible:ring-2 focus-visible:ring-[var(--k-brand)]';
export const kBtn = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-[15px] font-semibold disabled:opacity-50';
export const kBtnPrimary = `${kBtn} bg-[var(--k-brand-strong)] text-[var(--k-on-brand)] hover:opacity-90`;
export const kBtnGhost = `${kBtn} border border-[var(--k-line)] bg-[var(--k-surface)] hover:bg-[var(--k-fill)]`;
/** Nút trên thanh chàm. */
export const kBarBtn = `${kBtn} bg-[var(--k-bar-fill)] text-[var(--k-on-bar)] hover:bg-[var(--k-bar-fill-2)]`;
export const kIconBtn = 'grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-[var(--k-fill)] hover:bg-[var(--k-fill-2)]';

export function KitchenDialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[var(--k-overlay)] p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-[440px] rounded-lg border border-[var(--k-line)] bg-[var(--k-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--k-line)] px-4 py-3">
          <p className="text-[16px] font-bold">{title}</p>
          <button type="button" aria-label="Đóng" onClick={onClose} className={kIconBtn}><X size={18} aria-hidden /></button>
        </div>
        <div className="px-4 py-3 text-[14px]">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-[var(--k-line)] px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}
