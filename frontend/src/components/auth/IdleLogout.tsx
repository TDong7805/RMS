import { useEffect, useRef, useState } from 'react';
import type { StaffRole } from '@/api/auth';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { useAuth, useLogout } from '@/lib/auth';

/** Vai trò dùng máy chung ở quầy / văn phòng: để yên lâu thì tự đăng xuất. Bếp, Phục vụ không áp dụng. */
const ROLES: StaffRole[] = ['cashier', 'manager', 'warehouse'];
const IDLE_MS = 15 * 60_000;
const WARN_SECONDS = 60;
/** Lần cuối có thao tác — ghi chung để nhiều thẻ trình duyệt cùng tài khoản không đăng xuất nhau sai lúc. */
const KEY = 'rms.lastActive';
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

const readLast = () => Number(localStorage.getItem(KEY)) || Date.now();
const markActive = () => localStorage.setItem(KEY, String(Date.now()));

/**
 * Tự đăng xuất ở máy dùng chung: không thao tác 15 phút → hộp "Sắp đăng xuất sau 60 giây" (Vẫn làm tiếp / Đăng xuất ngay);
 * hết 60 giây vẫn không bấm thì đăng xuất về trang đăng nhập. Đặt một lần ở gốc app.
 */
export function IdleLogout() {
  const { data: user } = useAuth();
  const active = Boolean(user && ROLES.includes(user.role));
  return active ? <IdleTimer /> : null;
}

function IdleTimer() {
  const logout = useLogout();
  const [left, setLeft] = useState<number | null>(null); // số giây còn lại khi đang báo; null = chưa báo
  const warning = left !== null;
  const warningRef = useRef(false);
  warningRef.current = warning;

  useEffect(() => {
    markActive();
    let lastWrite = 0;
    const onActivity = () => {
      if (warningRef.current) return; // đang báo thì phải bấm "Vẫn làm tiếp"
      const now = Date.now();
      if (now - lastWrite > 5_000) {
        lastWrite = now;
        markActive();
      }
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const tick = window.setInterval(() => {
      const idle = Date.now() - readLast();
      if (idle < IDLE_MS) {
        if (warningRef.current) setLeft(null); // thẻ khác vừa có thao tác
        return;
      }
      const remain = Math.ceil((IDLE_MS + WARN_SECONDS * 1000 - idle) / 1000);
      setLeft(Math.max(0, remain));
    }, 1000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      window.clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    if (left === 0 && !logout.isPending) {
      localStorage.removeItem(KEY);
      logout.mutate();
    }
  }, [left, logout]);

  const stay = () => {
    markActive();
    setLeft(null);
  };

  return (
    <Modal
      open={warning}
      onOpenChange={(o) => !o && stay()}
      size="sm"
      title="Sắp tự đăng xuất"
      description="Máy này không có thao tác nào trong 15 phút. Để người khác không dùng nhầm tài khoản của bạn, hệ thống sẽ tự đăng xuất."
      footer={
        <>
          <Button variant="ghost" onClick={() => logout.mutate()} loading={logout.isPending}>Đăng xuất ngay</Button>
          <Button onClick={stay}>Vẫn làm tiếp</Button>
        </>
      }
    >
      <p className="text-[15px]" aria-live="polite">
        Tự đăng xuất sau <b className="font-mono tabular-nums">{left ?? WARN_SECONDS}</b> giây.
      </p>
    </Modal>
  );
}
