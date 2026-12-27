import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock3,
  FileText,
  History,
  KeyRound,
  LogIn,
  LogOut,
  Printer,
  ScanFace,
  UserRound,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, TextInput } from '@/components/common/Form';
import { Modal } from '@/components/common/Modal';
import { Skeleton } from '@/components/common/Skeleton';
import {
  clockIn,
  clockOut,
  enrollFace,
  getClock,
  getMyAttendance,
  getMyPayslip,
  getMyPayslips,
  getMyProfile,
  myAttendancePhotoUrl,
  myFacePhotoUrl,
  SELF_KEYS,
  updateMyProfile,
  type ClockStatus,
  type FaceCapture,
} from '@/api/self';
import type { AttendanceRow } from '@/types';
import { FaceCamera } from '@/features/self/FaceCamera';
import { MyShiftsView } from '@/features/self/MyShiftsView';
import { MyPinBlock } from '@/features/self/MyPinBlock';
import { addDays, dmyOf, hhmm, hoursText, parseYmd, pad, useWide, weekday, ymd } from '@/features/self/dates';
import { printPayslip } from '@/features/payroll/print';
import { formatCurrency } from '@/lib/format';
import { ValidationError } from '@/lib/common';
import { cn } from '@/lib/cn';

/*
 * "Thông tin của tôi" — Nhân viên phục vụ, Thu ngân, Nhân viên bếp, Kho: chấm công bằng khuôn mặt, ca làm, lịch sử chấm công
 * (kèm ảnh), phiếu lương (kỳ đã chốt), hồ sơ. Dùng ở Cổng nhân viên /nhan-vien (không hàng tab, mỗi mục một trang; máy tính
 * dùng bảng rộng) và /phuc-vu/toi (có hàng tab, bản dọc).
 */

type Tab = 'clock' | 'shifts' | 'history' | 'payslips' | 'profile';
export const MY_TABS: { id: Tab; label: string; icon: typeof Clock3 }[] = [
  // #35: tầng trên Cổng nhân viên đã có "Chấm công nhân viên" — tab này đặt tên theo việc làm để không trùng.
  { id: 'clock', label: 'Vào / tan ca', icon: ScanFace },
  { id: 'shifts', label: 'Ca làm', icon: CalendarClock },
  { id: 'history', label: 'Lịch sử chấm công', icon: History },
  { id: 'payslips', label: 'Phiếu lương', icon: FileText },
  { id: 'profile', label: 'Hồ sơ', icon: UserRound },
];

const dmIso = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
/** "hôm nay" / "ngày mai" / "thứ Hai" cho một thời điểm sắp tới. */
const relDay = (t: string | Date) => {
  const d = new Date(t), now = new Date();
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  return diff === 0 ? 'hôm nay' : diff === 1 ? 'ngày mai' : d.toLocaleDateString('vi-VN', { weekday: 'long' }).toLowerCase();
};
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const sourceText = (s: string) => (s === 'camera' ? 'Khuôn mặt' : s === 'excel' ? 'Từ Excel' : 'Nhập tay');

export function MyInfo({ hideTabs = false }: { /** Cổng nhân viên: chọn mục bằng thanh dưới / trang Tổng quan, không hiện hàng tab. */ hideTabs?: boolean } = {}) {
  const [params, setParams] = useSearchParams();
  const tab = (MY_TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'clock') as Tab;
  const wide = useWide() && hideTabs;
  return (
    <div className={cn('space-y-3', !hideTabs && 'mx-auto max-w-2xl')}>
      {hideTabs ? <h1 className="text-[20px] font-bold">{MY_TABS.find((t) => t.id === tab)?.label}</h1> : null}
      <div className={cn('no-scrollbar gap-1 overflow-x-auto rounded-[6px] bg-[var(--bg-subtle)] p-1', hideTabs ? 'hidden' : 'flex')} role="tablist">
        {MY_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams(id === 'clock' ? {} : { tab: id }, { replace: true })}
            className={cn('inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] px-2.5 text-[13px] font-semibold sm:flex-1', tab === id ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--text-secondary)]')}
          >
            <Icon size={15} className="shrink-0" />
            {id === 'history' ? 'Lịch sử' : label}
          </button>
        ))}
      </div>
      {tab === 'clock' ? <ClockTab /> : tab === 'shifts' ? <MyShiftsView /> : tab === 'history' ? <HistoryTab wide={wide} /> : tab === 'payslips' ? <PayslipsTab wide={wide} /> : <ProfileTab wide={wide} />}
    </div>
  );
}

/* ---------------------------------------------------------------- Chấm công */

/** Thẻ vào / tan ca. Chưa tới giờ: chỉ dòng chữ "Mở chấm công lúc …", nút đặc chỉ hiện khi tới giờ (N6). */
function ClockCard({ s, onCamera }: { s: ClockStatus; onCamera: (m: 'in' | 'out') => void }) {
  const face = s.face.status;
  const opensAt = s.next ? new Date(new Date(s.next.start).getTime() - (s.earlyMinutes ?? 30) * 60_000) : null;
  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      {s.open ? (
        <>
          <p className="text-[13px] font-semibold text-[var(--accent)]">Đang trong ca{s.open.shiftName ? ` · ${s.open.shiftName}` : ''}</p>
          <p className="mt-1 font-mono text-[28px] font-extrabold">Vào {hhmm(s.open.checkIn)}</p>
          {s.open.lateMinutes ? <p className="text-[13px] font-semibold text-[var(--danger)]">Đi trễ {s.open.lateMinutes} phút</p> : null}
          <Button className="mt-3 h-12 w-full text-[15px]" variant="danger" leadingIcon={<LogOut size={18} />} disabled={face !== 'approved' || !s.networkOk} onClick={() => onCamera('out')}>Tan ca bằng khuôn mặt</Button>
        </>
      ) : s.current ? (
        <>
          <p className="text-[13px] font-semibold text-[var(--text-muted)]">Ca hiện tại</p>
          <p className="mt-1 text-[20px] font-extrabold">{s.current.shiftName} <span className="font-mono">{hhmm(s.current.start)}–{hhmm(s.current.end)}</span></p>
          {s.current.areaName ? <p className="text-[13px] text-[var(--text-secondary)]">Khu phụ trách: <b>{s.current.areaName}</b></p> : null}
          <Button className="mt-3 h-12 w-full text-[15px]" leadingIcon={<LogIn size={18} />} disabled={face !== 'approved' || !s.networkOk} onClick={() => onCamera('in')}>Vào ca bằng khuôn mặt</Button>
        </>
      ) : (
        <div>
          <p className="text-[13px] font-semibold text-[var(--text-muted)]">{s.next ? 'Ca tiếp theo' : 'Bây giờ bạn không có ca nào'}</p>
          {s.next && opensAt ? (
            <>
              <p className="mt-0.5 text-[28px] font-bold leading-tight tracking-[-0.02em]"><span className="font-mono">{hhmm(s.next.start)}</span> {relDay(s.next.start)}</p>
              <p className="text-[13px] text-[var(--text-secondary)]">{s.next.shiftName} {hhmm(s.next.start)}–{hhmm(s.next.end)} · {weekday(new Date(s.next.start))} {dmIso(s.next.start)}{s.next.areaName ? ` · ${s.next.areaName}` : ''}</p>
              <p className="mt-3 rounded-[6px] bg-[var(--bg-subtle)] px-3 py-2.5 text-center text-[14px] text-[var(--text-secondary)]">
                Mở chấm công lúc <b className="font-mono text-[var(--text-primary)]">{hhmm(opensAt)}</b>{relDay(opensAt) === 'hôm nay' ? '' : ` ${relDay(opensAt)}`}
              </p>
            </>
          ) : <p className="mt-1 text-[13px] text-[var(--text-secondary)]">Chưa có ca nào trong 7 ngày tới.</p>}
        </div>
      )}
      {face !== 'approved' && (s.open || s.current) ? <p className="mt-2 text-center text-[13px] text-[var(--text-muted)]">Cần khuôn mặt được duyệt trước khi chấm công.</p> : null}
      {face === 'approved' && !s.networkOk && (s.open || s.current) ? <p className="mt-2 text-center text-[13px] text-[var(--danger)]">Kết nối WiFi của quán để chấm công.</p> : null}
    </div>
  );
}

/** Đăng ký khuôn mặt (chưa đăng ký / bị từ chối) hoặc ảnh đang chờ duyệt. */
function FaceEnrollCard({ s, consent, setConsent, onOpen }: { s: ClockStatus; consent: boolean; setConsent: (v: boolean) => void; onOpen: () => void }) {
  const face = s.face.status;
  return (
    <div id="khuon-mat" className="space-y-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-start gap-3">
        <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full', face === 'pending' ? 'bg-[var(--warning-soft)] text-[var(--warning)]' : face === 'rejected' ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : 'bg-[var(--accent-soft)] text-[var(--accent)]')}>
          {face === 'rejected' ? <AlertTriangle size={20} /> : <ScanFace size={20} />}
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-bold">{face === 'pending' ? 'Khuôn mặt đang chờ quản lý duyệt' : face === 'rejected' ? 'Khuôn mặt bị từ chối' : 'Đăng ký khuôn mặt để chấm công'}</p>
          <p className="text-[13px] text-[var(--text-secondary)]">
            {face === 'pending' ? 'Quản lý duyệt xong bạn sẽ nhận thông báo và chấm công được.'
              : face === 'rejected' ? `Lý do: ${s.face.rejectReason ?? '—'}. Vui lòng đăng ký lại.`
              : 'Chỉ cần làm một lần. Đứng nơi đủ sáng, không đeo khẩu trang / kính râm.'}
          </p>
        </div>
      </div>
      {face === 'pending' ? (
        <img src={myFacePhotoUrl()} alt="Ảnh khuôn mặt đã gửi" className="mx-auto h-40 w-32 rounded-[6px] object-cover" />
      ) : (
        <>
          <label className="flex items-start gap-2 rounded-[6px] bg-[var(--bg-subtle)] p-3 text-[13px]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
            <span>Tôi đồng ý cho nhà hàng thu thập ảnh và dữ liệu khuôn mặt của tôi <b>chỉ để chấm công</b>. Ảnh chấm công tự xóa sau thời gian lưu; dữ liệu khuôn mặt bị xóa khi tôi nghỉ việc (Nghị định 13/2023/NĐ-CP).</span>
          </label>
          <Button className="h-11 w-full" leadingIcon={<Camera size={16} />} disabled={!consent} onClick={onOpen}>Mở camera đăng ký</Button>
        </>
      )}
    </div>
  );
}

function RecentList({ recent }: { recent: ClockStatus['recent'] }) {
  if (!recent.length) return null;
  return (
    <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-3">
      <p className="mb-1.5 text-[13px] font-semibold">Gần đây</p>
      <ul className="divide-y divide-[var(--border)] text-[13.5px]">
        {recent.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 py-1.5">
            <span>{dmIso(r.checkIn)} · <b className="font-mono">{hhmm(r.checkIn)}</b> → <b className="font-mono">{r.checkOut ? hhmm(r.checkOut) : '…'}</b></span>
            <span className="text-[12px]">
              {r.lateMinutes ? <span className="text-[var(--danger-text)]">trễ {r.lateMinutes}′ </span> : null}
              {r.earlyMinutes ? <span className="text-[var(--marigold-text)]">sớm {r.earlyMinutes}′</span> : null}
              {!r.lateMinutes && !r.earlyMinutes && r.checkOut ? <CheckCircle2 size={14} aria-label="Đúng giờ" className="inline text-[var(--success)]" /> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ClockTab({ compact = false }: { /** Trang chủ Cổng nhân viên: thẻ vào ca trước, khuôn mặt thu gọn một dòng, không lặp "Gần đây". */ compact?: boolean } = {}) {
  // ?face=1 (từ nút "Đăng ký" ở Hồ sơ): mở sẵn phần đăng ký khuôn mặt và cuộn tới đó — không bắt bấm Đăng ký lần hai.
  const [params] = useSearchParams();
  const wantFace = params.get('face') === '1';
  const [faceOpen, setFaceOpen] = useState(!compact || wantFace);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: SELF_KEYS.clock, queryFn: getClock, refetchInterval: 30_000 });
  const [camera, setCamera] = useState<'in' | 'out' | 'enroll' | null>(null);
  const [consent, setConsent] = useState(false);

  const done = (s: ClockStatus, msg: string) => {
    qc.setQueryData(SELF_KEYS.clock, s);
    void qc.invalidateQueries({ queryKey: SELF_KEYS.all });
    // Phục vụ: sơ đồ trả clockedIn — cập nhật ngay dải "Chưa vào ca".
    void qc.invalidateQueries({ queryKey: ['phuc-vu'] });
    setCamera(null);
    toast.success(msg);
  };
  const fail = (e: unknown) => { setCamera(null); toast.error(errText(e, 'Không chấm công được'), { duration: 8000 }); void q.refetch(); };
  const inM = useMutation({ mutationFn: clockIn, onSuccess: (s) => done(s, s.open ? `Đã vào ca lúc ${hhmm(s.open.checkIn)}` : 'Đã vào ca'), onError: fail });
  const outM = useMutation({ mutationFn: clockOut, onSuccess: (s) => done(s, 'Đã tan ca — cảm ơn bạn!'), onError: fail });
  const enrollM = useMutation({
    mutationFn: (c: FaceCapture) => enrollFace({ descriptor: c.descriptor, photo: c.photo, consent }),
    onSuccess: () => { setCamera(null); toast.success('Đã gửi khuôn mặt — chờ quản lý duyệt'); void q.refetch(); },
    onError: (e) => { setCamera(null); toast.error(errText(e, 'Không đăng ký được')); },
  });
  const busy = inM.isPending || outM.isPending || enrollM.isPending;
  const loaded = Boolean(q.data);
  useEffect(() => {
    if (wantFace && loaded) document.getElementById('khuon-mat')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [wantFace, loaded]);

  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const s = q.data;
  if (!s) return <Skeleton className="h-60" />;

  if (camera) {
    return (
      <div className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
        {busy ? (
          <div className="grid h-60 place-items-center text-center text-[14px] text-[var(--text-secondary)]"><span><ScanFace size={36} className="mx-auto mb-2 animate-pulse text-[var(--accent)]" />Đang gửi và đối chiếu khuôn mặt…</span></div>
        ) : (
          <FaceCamera
            title={camera === 'enroll' ? 'Đăng ký khuôn mặt' : camera === 'in' ? 'Vào ca' : 'Tan ca'}
            onCancel={() => setCamera(null)}
            onCapture={(c) => (camera === 'enroll' ? enrollM.mutate(c) : camera === 'in' ? inM.mutate(c) : outM.mutate(c))}
          />
        )}
      </div>
    );
  }

  const face = s.face.status;
  const clockCard = <ClockCard s={s} onCamera={setCamera} />;
  const enroll = face !== 'approved' ? <FaceEnrollCard s={s} consent={consent} setConsent={setConsent} onOpen={() => setCamera('enroll')} /> : null;
  return (
    <div className="space-y-3">
      {/* Camera chỉ mở được qua HTTPS (hoặc localhost) — báo sớm thay vì đợi bấm nút. */}
      {!window.isSecureContext ? (
        <div className="flex items-start gap-3 rounded-[8px] border border-[var(--warning)] bg-[var(--warning-soft)] p-3 text-[13px]">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-[var(--warning)]" />
          <span>Trang đang mở bằng <b>http://</b> nên trình duyệt sẽ chặn camera. Hãy mở bằng địa chỉ <b>https://</b> của nhà hàng để chấm công bằng khuôn mặt.</span>
        </div>
      ) : null}
      {/* WiFi quán — chỉ hiện khi nhà hàng có giới hạn mạng (không thì thẻ này không giúp gì). */}
      {s.networkChecked ? (
        <div className={cn('flex items-center gap-3 rounded-[8px] border p-3', s.networkOk ? 'border-[var(--border)] bg-[var(--bg-surface)]' : 'border-[var(--danger)] bg-[var(--danger-soft)]')}>
          {s.networkOk ? <Wifi size={20} className="text-[var(--accent)]" /> : <WifiOff size={20} className="text-[var(--danger)]" />}
          <div className="min-w-0 text-[13.5px]">
            <p className="font-semibold">{s.networkOk ? 'Đang dùng WiFi của quán' : 'Bạn chưa kết nối WiFi của quán'}</p>
            <p className="text-[12px] text-[var(--text-muted)]">IP hiện tại: <span className="font-mono">{s.ip}</span></p>
          </div>
        </div>
      ) : null}

      {compact ? (
        <>
          {clockCard}
          {face !== 'approved' && !faceOpen ? (
            <div className={cn('flex items-center gap-3 rounded-[8px] border p-3', face === 'rejected' ? 'border-[var(--danger)] bg-[var(--danger-soft)]' : 'border-[var(--marigold)] bg-[var(--marigold-tint)]')}>
              <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-[6px]', face === 'rejected' ? 'bg-white text-[var(--danger)]' : 'bg-[var(--warning-soft)] text-[var(--warning)]')}>{face === 'rejected' ? <AlertTriangle size={18} /> : <ScanFace size={18} />}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block text-[14px]">{face === 'pending' ? 'Khuôn mặt đang chờ duyệt' : face === 'rejected' ? 'Khuôn mặt bị từ chối' : 'Chưa đăng ký khuôn mặt'}</b>
                <span className="block text-[12px] text-[var(--text-muted)]">{face === 'pending' ? 'Duyệt xong bạn sẽ nhận thông báo' : 'Cần để chấm công'}</span>
              </span>
              {face === 'pending' ? null : <Button variant="outline" className="h-11" onClick={() => setFaceOpen(true)}>{face === 'rejected' ? 'Đăng ký lại' : 'Đăng ký'}</Button>}
            </div>
          ) : null}
          {faceOpen ? enroll : null}
        </>
      ) : (
        <>
          {enroll}
          {clockCard}
          <RecentList recent={s.recent} />
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Lịch sử chấm công */

function MonthNav({ month, move }: { month: Date; move: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between rounded-[6px] border border-[var(--border)] bg-[var(--bg-surface)] p-1">
      <Button variant="ghost" className="h-11" onClick={() => move(-1)}>‹ Tháng trước</Button>
      <span className="text-[14px] font-semibold">Tháng {month.getMonth() + 1}/{month.getFullYear()}</span>
      <Button variant="ghost" className="h-11" onClick={() => move(1)}>Tháng sau ›</Button>
    </div>
  );
}

function LateEarly({ r }: { r: AttendanceRow }) {
  return (
    <>
      {r.lateMinutes ? <span className="mr-2 text-[var(--danger-text)]">Đi trễ {r.lateMinutes} phút</span> : null}
      {r.earlyMinutes ? <span className="mr-2 text-[var(--marigold-text)]">Về sớm {r.earlyMinutes} phút</span> : null}
    </>
  );
}

function HistoryTab({ wide }: { wide: boolean }) {
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const from = ymd(month);
  const to = ymd(addDays(new Date(month.getFullYear(), month.getMonth() + 1, 1), -1));
  const q = useQuery({ queryKey: SELF_KEYS.attendance(from, to), queryFn: () => getMyAttendance(from, to) });
  const [photo, setPhoto] = useState<string | null>(null);
  const total = useMemo(() => (q.data ?? []).reduce((s, r) => s + r.hours, 0), [q.data]);
  const anyPhoto = (q.data ?? []).some((r) => r.hasInPhoto || r.hasOutPhoto);
  const move = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const photoBtn = (r: AttendanceRow, kind: 'in' | 'out') => (
    <button type="button" onClick={() => setPhoto(myAttendancePhotoUrl(r.id, kind))} className="inline-flex min-h-11 items-center rounded-[6px] px-2 text-[13px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
      {kind === 'in' ? 'Ảnh vào ca' : 'Ảnh tan ca'}
    </button>
  );
  return (
    <div className="space-y-3">
      <MonthNav month={month} move={move} />
      {q.isError ? <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} /> : !q.data ? <Skeleton className="h-40" /> : q.data.length === 0 ? (
        <EmptyState icon={History} title="Tháng này chưa có chấm công" />
      ) : wide ? (
        <div className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]">
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-left text-[12px] text-[var(--text-muted)]">
                <th scope="col" className="px-4 py-2.5 font-semibold">Ngày</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Giờ vào</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Giờ ra</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">Số giờ</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Trễ / về sớm</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Cách chấm</th>
                {anyPhoto ? <th scope="col" className="px-4 py-2.5 font-semibold">Ảnh</th> : null}
              </tr>
            </thead>
            <tbody>
              {q.data.map((r) => {
                const d = parseYmd(r.date);
                return (
                  <tr key={r.id} className="border-b border-[var(--border)] last:border-b-0">
                    <td className="px-4 py-1.5 font-semibold">{d ? `${weekday(d)} ${dmyOf(r.date).slice(0, 5)}` : r.date}</td>
                    <td className="px-4 py-1.5 font-mono">{r.checkIn}</td>
                    <td className="px-4 py-1.5 font-mono">{r.checkOut ? `${r.checkOut}${r.overnight ? ' (+1)' : ''}` : r.missingOut ? <span className="font-sans font-semibold text-[var(--danger-text)]">Thiếu giờ ra</span> : <span className="font-sans text-[var(--text-muted)]">Đang trong ca</span>}</td>
                    <td className="px-4 py-1.5 text-right font-mono">{hoursText(r.hours)}</td>
                    <td className="px-4 py-1.5"><LateEarly r={r} />{!r.lateMinutes && !r.earlyMinutes ? <span className="text-[var(--text-muted)]">—</span> : null}</td>
                    <td className="px-4 py-1.5 text-[var(--text-secondary)]">{sourceText(r.source)}{r.note ? <span className="block text-[12px] text-[var(--text-muted)]">{r.note}</span> : null}</td>
                    {anyPhoto ? <td className="whitespace-nowrap px-2 py-0.5">{r.hasInPhoto ? photoBtn(r, 'in') : null}{r.hasOutPhoto ? photoBtn(r, 'out') : null}</td> : null}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-[var(--border-strong)] bg-[var(--bg-subtle)] font-semibold">
                <td className="px-4 py-2.5" colSpan={3}>Cả tháng · {q.data.length} lượt</td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right"><span className="font-mono">{hoursText(total)}</span> giờ</td>
                <td className="px-4 py-2.5" colSpan={anyPhoto ? 3 : 2} />
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <>
          <p className="text-[13px] text-[var(--text-secondary)]">{q.data.length} lượt · tổng <b className="font-mono">{hoursText(total)}</b> giờ</p>
          <ul className="space-y-2">
            {q.data.map((r) => (
              <li key={r.id} className="rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold">{parseYmd(r.date) ? `${weekday(parseYmd(r.date)!)} ` : ''}{dmyOf(r.date)}</span>
                  <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[12px] font-semibold text-[var(--text-secondary)]">{sourceText(r.source)}</span>
                </div>
                <p className="mt-0.5 text-[14px]">
                  <b className="font-mono">{r.checkIn}</b> → <b className="font-mono">{r.checkOut ?? '—'}</b>{r.overnight ? ' (+1)' : ''} · {hoursText(r.hours)} giờ
                  {r.missingOut ? <span className="ml-1 font-semibold text-[var(--danger-text)]">· Thiếu giờ ra</span> : null}
                </p>
                <p className="text-[13px]">
                  <LateEarly r={r} />
                  {r.note ? <span className="text-[var(--text-muted)]">{r.note}</span> : null}
                </p>
                {r.hasInPhoto || r.hasOutPhoto ? <div className="-ml-2 mt-1 flex gap-1">{r.hasInPhoto ? photoBtn(r, 'in') : null}{r.hasOutPhoto ? photoBtn(r, 'out') : null}</div> : null}
              </li>
            ))}
          </ul>
        </>
      )}
      <Modal open={photo !== null} onOpenChange={(o) => !o && setPhoto(null)} title="Ảnh chấm công">
        {photo ? <img src={photo} alt="Ảnh chấm công" className="mx-auto max-h-[60vh] rounded-[6px]" /> : null}
      </Modal>
    </div>
  );
}

/* ---------------------------------------------------------------- Phiếu lương */

function PayslipsTab({ wide }: { wide: boolean }) {
  const q = useQuery({ queryKey: SELF_KEYS.payslips, queryFn: getMyPayslips });
  const print = useMutation({ mutationFn: getMyPayslip, onSuccess: printPayslip, onError: (e) => toast.error(errText(e, 'Không mở được phiếu lương')) });
  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  if (!q.data) return <Skeleton className="h-40" />;
  if (!q.data.length) return <EmptyState icon={FileText} title="Chưa có phiếu lương" description="Phiếu lương hiện ở đây khi kỳ lương đã được chốt." />;
  const printBtn = (id: string) => (
    <Button variant="outline" className="h-11" leadingIcon={<Printer size={15} />} loading={print.isPending && print.variables === id} onClick={() => print.mutate(id)}>Xem / in</Button>
  );
  if (wide) {
    return (
      <div className="overflow-x-auto rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)]">
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-left text-[12px] text-[var(--text-muted)]">
              <th scope="col" className="px-4 py-2.5 font-semibold">Kỳ lương</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Từ ngày – đến ngày</th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">Số giờ</th>
              <th scope="col" className="px-4 py-2.5 text-right font-semibold">Thực nhận</th>
              <th scope="col" className="px-4 py-2.5"><span className="sr-only">Xem / in</span></th>
            </tr>
          </thead>
          <tbody>
            {q.data.map((p) => (
              <tr key={p.periodId} className="border-b border-[var(--border)] last:border-b-0">
                <td className="px-4 py-1.5 font-semibold">{p.name}</td>
                <td className="px-4 py-1.5 text-[var(--text-secondary)]">{dmyOf(p.startDate)} – {dmyOf(p.endDate)}</td>
                <td className="px-4 py-1.5 text-right font-mono">{hoursText(p.hours)}</td>
                <td className="px-4 py-1.5 text-right font-mono font-bold text-[var(--accent)]">{formatCurrency(p.total)}</td>
                <td className="px-4 py-1.5 text-right">{printBtn(p.periodId)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <ul className="space-y-2">
      {q.data.map((p) => (
        <li key={p.periodId} className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold">{p.name}</p>
            <p className="text-[13px] text-[var(--text-muted)]">{dmyOf(p.startDate)} – {dmyOf(p.endDate)} · {hoursText(p.hours)} giờ</p>
            <p className="font-mono text-[16px] font-bold text-[var(--accent)]">{formatCurrency(p.total)}</p>
          </div>
          {printBtn(p.periodId)}
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- Hồ sơ */

function ProfileTab({ wide }: { wide: boolean }) {
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: SELF_KEYS.profile, queryFn: getMyProfile });
  const face = useQuery({ queryKey: SELF_KEYS.clock, queryFn: getClock }).data?.face;
  const [form, setForm] = useState<{ email: string; phone: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: updateMyProfile,
    onSuccess: (p) => { qc.setQueryData(SELF_KEYS.profile, p); setForm(null); setErrors({}); toast.success('Đã lưu hồ sơ'); },
    onError: (e) => (e instanceof ValidationError ? setErrors(e.fields) : toast.error(errText(e, 'Không lưu được'))),
  });
  if (q.isError) return <BlockError onRetry={() => void q.refetch()} retrying={q.isFetching} />;
  const p = q.data;
  if (!p) return <Skeleton className="h-40" />;
  const f = form ?? { email: p.email, phone: p.phone };
  const initials = p.fullName.split(' ').slice(-2).map((w) => w[0]).join('');
  const st = face?.status;

  const who = (
    <div className="flex items-center gap-3">
      {st === 'approved' ? (
        <img src={myFacePhotoUrl()} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[var(--accent-soft)] font-mono text-[16px] font-bold text-[var(--accent)]">{initials}</span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[16px] font-bold">{p.fullName}</p>
        <p className="text-[13px] text-[var(--text-muted)]">@{p.username} · {p.roleName} · {formatCurrency(p.hourlyRate)}/giờ</p>
      </div>
    </div>
  );
  const faceBlock = (
    <div className="flex items-center gap-3 rounded-[6px] bg-[var(--bg-subtle)] p-3">
      <ScanFace size={20} aria-hidden className={st === 'approved' ? 'text-[var(--success)]' : st === 'rejected' ? 'text-[var(--danger)]' : 'text-[var(--warning)]'} />
      <span className="min-w-0 flex-1 text-[13.5px]">
        <b className="block">Khuôn mặt chấm công</b>
        <span className={st === 'rejected' ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]'}>
          {st === 'approved' ? 'Đã duyệt' : st === 'pending' ? 'Đang chờ quản lý duyệt' : st === 'rejected' ? 'Bị từ chối, cần đăng ký lại' : 'Chưa đăng ký'}
        </span>
      </span>
      {st && st !== 'approved' && st !== 'pending' ? <Button variant="outline" className="h-11" onClick={() => setParams({ face: '1' })}>Đăng ký</Button> : null}
    </div>
  );
  const fields = (
    <>
      <Field label="Email" htmlFor="me-email" error={errors.email} required>
        <TextInput id="me-email" type="email" className="h-11" value={f.email} invalid={Boolean(errors.email)} onChange={(e) => setForm({ ...f, email: e.target.value })} />
      </Field>
      <Field label="Số điện thoại" htmlFor="me-phone" error={errors.phone}>
        <TextInput id="me-phone" inputMode="tel" className="h-11" value={f.phone} invalid={Boolean(errors.phone)} onChange={(e) => setForm({ ...f, phone: e.target.value })} />
      </Field>
      <p className="text-[12px] text-[var(--text-muted)]">Họ tên, vai trò, mức lương do quản lý cập nhật.</p>
      <div className="flex flex-wrap gap-2">
        <Button className="h-11" disabled={!form} loading={save.isPending} onClick={() => save.mutate(f)}>Lưu</Button>
        <Button variant="outline" className="h-11" leadingIcon={<KeyRound size={15} />} onClick={() => navigate('/doi-mat-khau')}>Đổi mật khẩu</Button>
      </div>
    </>
  );

  if (wide) {
    return (
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section aria-label="Thông tin" className="space-y-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
          {who}
          {faceBlock}
          <MyPinBlock />
        </section>
        <section aria-label="Liên hệ" className="space-y-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
          <h2 className="text-[15px] font-bold">Liên hệ</h2>
          {fields}
        </section>
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-surface)] p-4">
      {who}
      {faceBlock}
      <MyPinBlock />
      {fields}
    </div>
  );
}
