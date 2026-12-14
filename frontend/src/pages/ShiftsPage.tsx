import { useEffect, useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarRange, ChevronLeft, ChevronRight, Clock, Copy, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { Field, SelectInput, TextArea, TextInput } from '@/components/common/Form';
import { ConfirmDialog, Modal } from '@/components/common/Modal';
import { DataTable, PageHeader, PageTabs, TableSkeleton, Td, Th } from '@/components/common/PageParts';
import { assignShift, copyWeek, createShift, deleteShift, setAssignmentArea, shiftHours, unassignShift, updateShift } from '@/api/shifts';
import { qk, useAreas, useAssignments, useEmployees, useShifts } from '@/features/management/queries';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { cn } from '@/lib/cn';
import { ROLES, ROLE_KEYS, WEEKDAYS_SHORT } from '@/lib/labels';
import { formatDayMonth } from '@/lib/format';
import { errorMessage, fromDateKey, toDateKey } from '@/lib/common';
import { roleGaps, shiftSpan, spansLabel, type RoleGap } from '@/features/management/shiftCoverage';
import type { Employee, RoleKey, Shift, ShiftAssignment, ShiftInput } from '@/types';

type Tab = 'shifts' | 'schedule';
/** Màu chọn cho ca, cùng tông với màu chàm khu Quản lý. Ca cũ giữ màu đã lưu. */
const COLORS: { value: string; name: string }[] = [
  { value: '#24347a', name: 'Chàm' },
  { value: '#d9821f', name: 'Cam nghệ' },
  { value: '#1f6b4c', name: 'Xanh ngọc' },
  { value: '#6f7bbb', name: 'Chàm nhạt' },
  { value: '#8a5a9e', name: 'Tím mận' },
  { value: '#4f74c4', name: 'Xanh lam' },
  { value: '#a39e8f', name: 'Xám' },
];
/** Nền nhạt pha từ màu ca, chữ giữ màu thường để đủ tương phản. */
const tint = (color: string, pct = 14) => `color-mix(in srgb, ${color} ${pct}%, var(--bg-surface))`;
const DANGER_BG = 'color-mix(in srgb, var(--danger) 8%, var(--bg-surface))';

/** "06:00"–"14:30" → "6–14:30" (ghi trong ô lịch theo nhân viên). */
function shortHours(s: Shift): string {
  const t = (v: string) => {
    const [h, m] = v.slice(0, 5).split(':');
    return m === '00' ? String(Number(h)) : `${Number(h)}:${m}`;
  };
  return `${t(s.startTime)}–${t(s.endTime)}`;
}

function mondayOf(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** Tuần mở mặc định: Chủ nhật thì mở tuần sau (tuần này chỉ còn một ngày xếp được). */
function startWeek(): Date {
  const now = new Date();
  const d = mondayOf(now);
  if (now.getDay() === 0) d.setDate(d.getDate() + 7);
  return d;
}

export function ShiftsPage() {
  const [tab, setTab] = useState<Tab>('schedule');
  return (
    <AppShell meta={{ label: 'Ca làm', parent: 'Nhân viên' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader title="Ca làm" />
        <PageTabs<Tab>
          ariaLabel="Chức năng ca làm việc"
          value={tab}
          onChange={setTab}
          items={[
            { value: 'schedule', label: 'Phân công ca', icon: <CalendarRange size={16} /> },
            { value: 'shifts', label: 'Danh sách ca', icon: <Clock size={16} /> },
          ]}
        />
        {tab === 'shifts' ? <ShiftList /> : <ScheduleBoard />}
      </div>
    </AppShell>
  );
}

/* =========================================================== Danh sách ca */

function ShiftList() {
  const query = useShifts();
  const [modal, setModal] = useState<{ open: boolean; shift: Shift | null }>({ open: false, shift: null });
  const [toDelete, setToDelete] = useState<(Shift & { assignmentCount: number }) | null>(null);

  const deleteMutation = useApiMutation((s: Shift) => deleteShift(s.id), {
    invalidate: [qk.shifts],
    success: 'Xóa thành công',
    onSuccess: () => setToDelete(null),
  });

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-5">
        <p className="text-[13px] text-[var(--text-muted)]">Ca qua đêm: nhập giờ kết thúc nhỏ hơn giờ bắt đầu, ví dụ 22:00 – 06:00.</p>
        <Button size="sm" leadingIcon={<Plus size={15} />} onClick={() => setModal({ open: true, shift: null })}>Thêm ca</Button>
      </div>
      {query.isError ? (
        <div className="p-5"><BlockError onRetry={() => void query.refetch()} /></div>
      ) : query.isLoading || !query.data ? (
        <TableSkeleton rows={4} />
      ) : query.data.length === 0 ? (
        <div className="p-5"><EmptyState icon={Clock} title="Chưa có ca làm việc" description="Thêm ca đầu tiên để bắt đầu phân công." /></div>
      ) : (
        <DataTable minWidth={720}>
          <thead>
            <tr>
              <Th>Tên ca</Th>
              <Th>Khung giờ</Th>
              <Th className="text-right">Số giờ</Th>
              <Th>Ghi chú</Th>
              <Th className="text-right">Số lần đã xếp</Th>
              <Th className="text-right">Thao tác</Th>
            </tr>
          </thead>
          <tbody>
            {query.data.map((s) => (
              <tr key={s.id} className="hover:bg-[var(--bg-subtle)]">
                <Td>
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <span className="h-3 w-3 rounded-full" style={{ background: s.color }} />
                    {s.name}
                  </span>
                </Td>
                <Td className="font-mono">{s.startTime} – {s.endTime}</Td>
                <Td className="text-right font-mono">{shiftHours(s).toString().replace('.', ',')}h</Td>
                <Td className="max-w-[280px] truncate text-[var(--text-secondary)]">{s.note || '—'}</Td>
                <Td className="text-right font-mono">{s.assignmentCount}</Td>
                <Td className="text-right">
                  <div className="inline-flex gap-0.5">
                    <Button size="sm" variant="ghost" aria-label={`Sửa ${s.name}`} onClick={() => setModal({ open: true, shift: s })}><Pencil size={14} /></Button>
                    <Button size="sm" variant="ghost" aria-label={`Xóa ${s.name}`} onClick={() => setToDelete(s)}><Trash2 size={14} /></Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <ShiftModal state={modal} onClose={() => setModal({ open: false, shift: null })} />
      <ConfirmDialog
        open={Boolean(toDelete) && toDelete!.assignmentCount === 0}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Xóa ca làm việc?"
        description={`Ca “${toDelete?.name}” sẽ bị xóa khỏi hệ thống.`}
        confirmLabel="Xóa"
        loading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
      {/* Ca đã có người được xếp thì không xóa được: chỉ báo lý do, không hiện nút "Xóa". */}
      <Modal
        open={Boolean(toDelete) && toDelete!.assignmentCount > 0}
        onOpenChange={(o) => !o && setToDelete(null)}
        size="sm"
        title="Chưa xóa được ca này"
        footer={<Button variant="outline" onClick={() => setToDelete(null)}>Đóng</Button>}
      >
        <p className="text-[14px] text-[var(--text-secondary)]">
          Ca “{toDelete?.name}” đã có {toDelete?.assignmentCount} lượt phân công nên chưa xóa được. Hãy hủy các phân công trước; lượt của
          những ngày đã qua được giữ lại để tính lương nên ca đó sẽ không xóa được nữa.
        </p>
      </Modal>
    </Card>
  );
}

function ShiftModal({ state, onClose }: { state: { open: boolean; shift: Shift | null }; onClose: () => void }) {
  const [form, setForm] = useState<ShiftInput>({ name: '', startTime: '08:00', endTime: '16:00', color: COLORS[0].value, note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!state.open) return;
    const s = state.shift;
    setForm(s ? { name: s.name, startTime: s.startTime, endTime: s.endTime, color: s.color, note: s.note } : { name: '', startTime: '08:00', endTime: '16:00', color: COLORS[0].value, note: '' });
    setErrors({});
  }, [state]);

  const mutation = useApiMutation((input: ShiftInput) => (state.shift ? updateShift(state.shift.id, input) : createShift(input)), {
    invalidate: [qk.shifts, qk.assignments],
    success: state.shift ? 'Cập nhật ca làm việc thành công' : 'Thêm ca làm việc thành công',
    onFieldErrors: setErrors,
    onSuccess: onClose,
  });

  const set = <K extends keyof ShiftInput>(k: K, v: ShiftInput[K]) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrors((p) => ({ ...p, [k]: '' }));
  };

  return (
    <Modal
      open={state.open}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title={state.shift ? `Sửa ${state.shift.name}` : 'Thêm ca làm việc'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button type="submit" form="shift-form" loading={mutation.isPending}>{state.shift ? 'Cập nhật' : 'Lưu'}</Button>
        </>
      }
    >
      <form
        id="shift-form"
        noValidate
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!form.name.trim()) return setErrors({ name: 'Vui lòng nhập tên ca' });
          mutation.mutate(form);
        }}
      >
        <Field label="Tên ca" htmlFor="s-name" required error={errors.name} className="col-span-2">
          <TextInput id="s-name" value={form.name} maxLength={40} invalid={Boolean(errors.name)} onChange={(e) => set('name', e.target.value)} placeholder="VD: Ca sáng" />
        </Field>
        <Field label="Giờ bắt đầu" htmlFor="s-start" required error={errors.startTime}>
          <TextInput id="s-start" type="time" value={form.startTime} invalid={Boolean(errors.startTime)} onChange={(e) => set('startTime', e.target.value)} />
        </Field>
        <Field label="Giờ kết thúc" htmlFor="s-end" required error={errors.endTime}>
          <TextInput id="s-end" type="time" value={form.endTime} invalid={Boolean(errors.endTime)} onChange={(e) => set('endTime', e.target.value)} />
        </Field>
        <Field label="Màu hiển thị" className="col-span-2">
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button key={c.value} type="button" aria-label={`Màu ${c.name}`} title={c.name} aria-pressed={form.color === c.value} onClick={() => set('color', c.value)} className={cn('h-7 w-7 rounded-full ring-offset-2 ring-offset-[var(--bg-surface)]', form.color === c.value && 'ring-2 ring-[var(--text-primary)]')} style={{ background: c.value }} />
            ))}
          </div>
        </Field>
        <Field label="Ghi chú" htmlFor="s-note" className="col-span-2">
          <TextArea id="s-note" rows={2} maxLength={200} value={form.note} onChange={(e) => set('note', e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}

/* =========================================================== Phân công */

type AssignState = { employeeId: string; date: string; shiftId?: string; role?: RoleKey };

function ScheduleBoard() {
  const qc = useQueryClient();
  const [weekStart, setWeekStart] = useState(startWeek);
  const [role, setRole] = useState<RoleKey | ''>('');
  const [assign, setAssign] = useState<AssignState | null>(null);
  // Mặc định xem theo ca (hàng = ca); "Theo nhân viên" là kiểu cũ (hàng = nhân viên). Nhớ lựa chọn trên máy.
  const [view, setView] = useState<'shift' | 'staff'>(() => (localStorage.getItem('rms-schedule-view') === 'staff' ? 'staff' : 'shift'));
  useEffect(() => localStorage.setItem('rms-schedule-view', view), [view]);
  const [areaEdit, setAreaEdit] = useState<{ id: string; label: string; areaId: string | null } | null>(null);
  const areas = useAreas().data ?? [];
  const areaName = (id: string | null) => (id ? areas.find((a) => a.id === id)?.name ?? null : null);

  const days = useMemo(
    () =>
      Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(weekStart);
        d.setDate(weekStart.getDate() + i);
        return d;
      }),
    [weekStart],
  );
  const from = toDateKey(days[0]);
  const to = toDateKey(days[6]);
  // Lấy thêm ngày trước thứ Hai: ca qua đêm Chủ nhật tuần trước vẫn có mặt sáng thứ Hai.
  const loadFrom = useMemo(() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 1);
    return toDateKey(d);
  }, [weekStart]);
  const todayKey = toDateKey(new Date());
  const tomorrowKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toDateKey(d);
  }, []);

  const employeesQuery = useEmployees(from, to);
  const shiftsQuery = useShifts();
  const assignmentsQuery = useAssignments(loadFrom, to);
  // Tuần trước (để biết có bao nhiêu lượt chép được sang tuần đang xem).
  const prevFrom = useMemo(() => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() - 7);
    return toDateKey(d);
  }, [weekStart]);
  const prevQuery = useAssignments(prevFrom, loadFrom);
  const [copyAsk, setCopyAsk] = useState(false);
  const shifts = useMemo(() => shiftsQuery.data ?? [], [shiftsQuery.data]);
  const assignments = useMemo(() => assignmentsQuery.data ?? [], [assignmentsQuery.data]);
  const allEmployees = useMemo(() => employeesQuery.data ?? [], [employeesQuery.data]);
  const employees = allEmployees.filter((e) => !role || e.role === role);
  const empById = useMemo(() => new Map(allEmployees.map((e) => [e.id, e])), [allEmployees]);

  /** Bộ phận hở giờ của từng ô "ca|ngày" (chỉ hôm nay và sau này). */
  const gaps = useMemo(() => {
    const m = new Map<string, RoleGap[]>();
    for (const s of shifts) {
      for (const d of days) {
        const key = toDateKey(d);
        if (key < todayKey) continue;
        m.set(`${s.id}|${key}`, roleGaps(s, key, shifts, assignments, empById));
      }
    }
    return m;
  }, [shifts, days, assignments, empById, todayKey]);

  const futureCells = [...gaps.keys()].length;
  const short = [...gaps.entries()].filter(([, g]) => g.length);
  const urgent = short.filter(([k]) => {
    const day = k.split('|')[1];
    return day === todayKey || day === tomorrowKey;
  }).length;

  const restore = (a: ShiftAssignment) =>
    assignShift(a.employeeId, a.shiftId, [a.date], a.areaId)
      .then(() => {
        void qc.invalidateQueries({ queryKey: qk.assignments });
        void qc.invalidateQueries({ queryKey: qk.shifts });
        toast.success('Đã xếp lại như cũ');
      })
      .catch((e) => toast.error(errorMessage(e)));

  const unassignMutation = useApiMutation((a: ShiftAssignment) => unassignShift(a.id), {
    invalidate: [qk.assignments, qk.shifts],
    onSuccess: (_r, a) => {
      const e = empById.get(a.employeeId);
      const s = shifts.find((x) => x.id === a.shiftId);
      toast.success('Đã hủy phân công', {
        description: e && s ? `${e.fullName} · ${s.name} ${formatDayMonth(fromDateKey(a.date))}` : undefined,
        action: { label: 'Hoàn tác', onClick: () => void restore(a) },
        duration: 8000,
      });
    },
  });

  const showStatus = !(employeesQuery.isLoading || shiftsQuery.isLoading || assignmentsQuery.isLoading) && shifts.length > 0 && futureCells > 0;

  /** Lượt tuần trước rơi vào ngày từ hôm nay của tuần đang xem (số này là trước khi bỏ lượt trùng / đã có). */
  const copyable = (prevQuery.data ?? []).filter((a) => addDays(a.date, 7) >= todayKey && addDays(a.date, 7) <= to).length;
  const copyMutation = useApiMutation(() => copyWeek(from), {
    invalidate: [qk.assignments, qk.shifts],
    onSuccess: (r) => {
      setCopyAsk(false);
      const head = r.copied ? `Đã chép ${r.copied} lượt phân công` : 'Không có lượt nào được chép';
      if (!r.skipped.length) return void toast.success(head);
      toast[r.copied ? 'success' : 'warning'](`${head}, bỏ qua ${r.skipped.length} lượt`, {
        description: (
          <ul className="mt-1 space-y-0.5">
            {r.skipped.slice(0, 4).map((s) => <li key={s}>{s}</li>)}
            {r.skipped.length > 4 ? <li>… và {r.skipped.length - 4} lượt khác</li> : null}
          </ul>
        ),
        duration: 12000,
      });
    },
  });

  const moveWeek = (delta: number) => {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + delta * 7);
    setWeekStart(d);
  };

  const loading = employeesQuery.isLoading || shiftsQuery.isLoading || assignmentsQuery.isLoading;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="icon" variant="outline" aria-label="Tuần trước" onClick={() => moveWeek(-1)} className="h-9 w-9"><ChevronLeft size={16} /></Button>
          <Button size="sm" variant="outline" onClick={() => setWeekStart(mondayOf(new Date()))}>Tuần này</Button>
          <Button size="icon" variant="outline" aria-label="Tuần sau" onClick={() => moveWeek(1)} className="h-9 w-9"><ChevronRight size={16} /></Button>
          <span className="ml-2 font-mono text-[13px] font-semibold">{formatDayMonth(days[0])} – {formatDayMonth(days[6])}/{days[6].getFullYear()}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-control bg-[var(--bg-subtle)] p-1" role="group" aria-label="Kiểu xem lịch">
            {([['shift', 'Theo ca'], ['staff', 'Theo nhân viên']] as const).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn('h-8 rounded-item px-3 text-[13px] font-semibold', view === v ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-sm' : 'text-[var(--text-secondary)]')}>{l}</button>
            ))}
          </div>
          <SelectInput aria-label="Lọc theo vai trò" value={role} onChange={(e) => setRole(e.target.value as RoleKey | '')} placeholder="Tất cả bộ phận" options={ROLE_KEYS.map((r) => ({ value: r, label: ROLES[r].label }))} className="w-[190px]" />
          <Button
            size="sm"
            variant="outline"
            leadingIcon={<Copy size={15} />}
            disabled={!copyable}
            title={copyable ? undefined : 'Tuần trước không có lượt nào chép được vào các ngày còn lại của tuần này'}
            onClick={() => setCopyAsk(true)}
          >
            Chép tuần trước
          </Button>
          <Button size="sm" leadingIcon={<UserPlus size={15} />} onClick={() => setAssign({ employeeId: '', date: from < todayKey ? todayKey : from, role: role || undefined })}>
            Phân công
          </Button>
        </div>
        {showStatus || (view === 'staff' && shifts.length > 0) ? (
          <div className="flex w-full flex-wrap items-center gap-1.5">
            {showStatus ? (
              <span className="mr-2 text-[13px]" aria-live="polite">
                {short.length === 0 ? (
                  <span className="font-semibold text-[var(--success)]">Đã đủ người các ngày còn lại</span>
                ) : (
                  <>
                    <span className="font-semibold text-[var(--text-primary)]">Còn {short.length} ca thiếu người</span>
                    {urgent ? <span className="font-semibold text-[var(--danger)]"> · {urgent} ca trong hôm nay và ngày mai</span> : null}
                  </>
                )}
              </span>
            ) : null}
            {view === 'staff' ? (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Chú thích ca">
                {[...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime)).map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1.5 rounded-pill border border-[var(--border)] px-2.5 py-0.5 text-[12px] text-[var(--text-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                    <span className="font-semibold text-[var(--text-primary)]">{s.name}</span>
                    <span className="font-mono">{s.startTime}–{s.endTime}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {employeesQuery.isError || assignmentsQuery.isError ? (
        <div className="p-5"><BlockError onRetry={() => { void employeesQuery.refetch(); void assignmentsQuery.refetch(); }} /></div>
      ) : loading ? (
        <TableSkeleton rows={6} cols={8} />
      ) : view === 'shift' ? (
        <div className={cn(assignmentsQuery.isFetching && 'opacity-60')}>
          <ShiftGrid
            days={days}
            shifts={shifts}
            assignments={assignments}
            empById={empById}
            gaps={gaps}
            roleFilter={role}
            areaName={areaName}
            todayKey={todayKey}
            tomorrowKey={tomorrowKey}
            onAdd={(date, shiftId, r) => setAssign({ employeeId: '', date, shiftId, role: r })}
            onUnassign={(a) => unassignMutation.mutate(a)}
            onArea={(a, label) => setAreaEdit({ id: a.id, label, areaId: a.areaId })}
          />
        </div>
      ) : (
        <div className={cn(SCROLL_BOX, assignmentsQuery.isFetching && 'opacity-60')}>
          <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-[13px]">
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-30 w-[200px] border-b border-r border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-2.5 text-left text-[12.5px] font-semibold text-[var(--text-secondary)]">Nhân viên</th>
                {days.map((d) => <DayHead key={toDateKey(d)} d={d} todayKey={todayKey} />)}
              </tr>
            </thead>
            <tbody>
              {employees.map((emp) => (
                <tr key={emp.id}>
                  <td className="sticky left-0 z-10 border-b border-r border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2">
                    <p className="truncate font-semibold">{emp.fullName}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {ROLES[emp.role].label}
                      {emp.status !== 'active' ? (
                        <span className="ml-1.5 rounded-full bg-[var(--bg-subtle)] px-1.5 py-px text-[12px] font-semibold text-[var(--text-secondary)]">
                          {emp.status === 'locked' ? 'Đã khóa' : 'Đã nghỉ'}
                        </span>
                      ) : null}
                    </p>
                  </td>
                  {days.map((d) => {
                    const key = toDateKey(d);
                    const past = key < todayKey;
                    const items = assignments.filter((a) => a.employeeId === emp.id && a.date === key);
                    return (
                      <td key={key} className={cn('group border-b border-l border-[var(--border)] px-1.5 py-1.5 align-top', past && 'bg-[color-mix(in_srgb,var(--bg-subtle)_50%,transparent)]', key === todayKey && 'bg-[color-mix(in_srgb,var(--accent-soft)_40%,transparent)]')}>
                        <div className="flex min-h-[44px] flex-col gap-1">
                          {items.map((a) => {
                            const s = shifts.find((x) => x.id === a.shiftId);
                            if (!s) return null;
                            const area = areaName(a.areaId);
                            const waiter = emp.role === 'waiter';
                            return (
                              <span
                                key={a.id}
                                className={cn('group/chip flex items-center gap-1.5 rounded-item px-2 py-1 text-[12px] font-semibold', past ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]')}
                                style={{ background: past ? 'var(--bg-subtle)' : tint(s.color) }}
                                title={`${s.name} ${s.startTime}–${s.endTime}${area ? ' · ' + area : ''}`}
                              >
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
                                {waiter && !past ? (
                                  <button type="button" className="min-w-0 flex-1 truncate text-left hover:underline" title="Đổi khu vực phụ trách" onClick={() => setAreaEdit({ id: a.id, label: `${emp.fullName} – ${s.name} ${formatDayMonth(d)}`, areaId: a.areaId })}>
                                    {s.name} <span className="font-medium text-[var(--text-secondary)]">{shortHours(s)}</span>{area ? <span className="block truncate text-[12px] font-medium text-[var(--accent)]">{area}</span> : <span className="block text-[12px] font-medium text-[var(--text-muted)]">+ gán khu</span>}
                                  </button>
                                ) : (
                                  <span className="min-w-0 flex-1 truncate">{s.name} <span className="font-medium">{shortHours(s)}</span>{area ? <span className="block truncate text-[12px] font-medium">{area}</span> : null}</span>
                                )}
                                {!past ? <UnassignButton label={`Hủy ${s.name} của ${emp.fullName}`} group="chip" onClick={() => unassignMutation.mutate(a)} /> : null}
                              </span>
                            );
                          })}
                          {!past && emp.status === 'active' ? (
                            <button
                              type="button"
                              aria-label={`Phân công ${emp.fullName} ngày ${formatDayMonth(d)}`}
                              onClick={() => setAssign({ employeeId: emp.id, date: key })}
                              className="grid h-6 place-items-center rounded-item border border-dashed border-[var(--border-strong)] text-[var(--text-muted)] opacity-0 transition-opacity hover:border-[var(--accent)] hover:text-[var(--accent)] focus:opacity-100 group-hover:opacity-100"
                            >
                              <Plus size={12} />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AssignModal
        state={assign}
        days={days}
        employees={allEmployees.filter((e) => e.status === 'active')}
        shifts={shifts}
        assignments={assignments}
        weekFrom={from}
        areas={areas}
        onClose={() => setAssign(null)}
      />
      <AreaModal state={areaEdit} areas={areas} onClose={() => setAreaEdit(null)} />
      <ConfirmDialog
        open={copyAsk}
        onOpenChange={setCopyAsk}
        tone="primary"
        title="Chép phân công tuần trước?"
        description={`Chép ${copyable} lượt của tuần ${formatDayMonth(fromDateKey(prevFrom))} – ${formatDayMonth(fromDateKey(addDays(prevFrom, 6)))} sang tuần ${formatDayMonth(days[0])} – ${formatDayMonth(days[6])}, chỉ các ngày từ hôm nay. Lượt trùng giờ, đã có sẵn hoặc của người đã nghỉ sẽ được bỏ qua.`}
        confirmLabel="Chép"
        cancelLabel="Đóng"
        loading={copyMutation.isPending}
        onConfirm={() => copyMutation.mutate(undefined)}
      />
    </Card>
  );
}

/** Nút × hủy phân công: hiện khi rê chuột hoặc khi tới bằng phím Tab, vùng bấm 24px. */
function UnassignButton({ label, group, onClick }: { label: string; group: 'chip' | 'name'; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title="Hủy phân công"
      onClick={onClick}
      className={cn(
        '-my-1 -mr-1 ml-auto grid h-6 w-6 shrink-0 place-items-center rounded-item text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-hover)] hover:text-[var(--danger)] focus-visible:opacity-100',
        group === 'chip' ? 'group-hover/chip:opacity-100' : 'group-hover/name:opacity-100',
      )}
    >
      <X size={13} />
    </button>
  );
}

/** Hai lượt có trùng giờ không (tính cả ca qua đêm hôm trước). */
function overlaps(shift: Shift, date: string, other: Shift, otherDate: string): boolean {
  const [a0, a1] = shiftSpan(shift);
  let [b0, b1] = shiftSpan(other);
  if (otherDate !== date) {
    if (otherDate > date) {
      b0 += 1440;
      b1 += 1440;
    } else {
      b0 -= 1440;
      b1 -= 1440;
    }
  }
  return a0 < b1 && b0 < a1;
}

function addDays(key: string, n: number): string {
  const d = fromDateKey(key);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

function AssignModal({
  state,
  days,
  employees,
  shifts,
  assignments,
  weekFrom,
  areas,
  onClose,
}: {
  state: AssignState | null;
  days: Date[];
  employees: Employee[];
  shifts: Shift[];
  assignments: ShiftAssignment[];
  weekFrom: string;
  areas: { id: string; name: string }[];
  onClose: () => void;
}) {
  const [employeeId, setEmployeeId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [areaId, setAreaId] = useState('');
  const isWaiter = employees.find((e) => e.id === employeeId)?.role === 'waiter';
  const [dates, setDates] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    if (!state) return;
    setEmployeeId(state.employeeId);
    setShiftId(state.shiftId ?? '');
    setAreaId('');
    setDates(state.date ? [state.date] : []);
    setErrors({});
  }, [state]);

  const mutation = useApiMutation(() => assignShift(employeeId, shiftId, [...dates].sort(), isWaiter && areaId ? areaId : null), {
    invalidate: [qk.assignments, qk.shifts],
    success: 'Phân công ca làm việc thành công',
    onFieldErrors: setErrors,
    onSuccess: onClose,
  });

  const toggleDate = (key: string) => {
    setErrors((p) => ({ ...p, dates: '' }));
    setDates((prev) => (prev.includes(key) ? prev.filter((d) => d !== key) : [...prev, key]));
  };

  /**
   * Danh sách người: chia nhóm theo bộ phận, bộ phận đang thiếu lên đầu; cạnh tên ghi số ca trong tuần;
   * người đã có ca trùng giờ vào ngày đã chọn thì làm mờ (không chọn được).
   */
  const employeeOptions = useMemo(() => {
    const shiftById = new Map(shifts.map((s) => [s.id, s]));
    const chosen = shiftById.get(shiftId);
    const order = state?.role ? [state.role, ...ROLE_ORDER.filter((r) => r !== state.role)] : ROLE_ORDER;
    return order.flatMap((r) =>
      employees
        .filter((e) => e.role === r)
        .map((e) => {
          const mine = assignments.filter((a) => a.employeeId === e.id);
          const week = mine.filter((a) => a.date >= weekFrom).length;
          let note = '';
          let busy = false;
          for (const day of [...dates].sort()) {
            const near = mine.filter((a) => a.date === day || a.date === addDays(day, -1));
            const sameDay = near.filter((a) => a.date === day);
            const clash = chosen ? near.find((a) => {
              const s = shiftById.get(a.shiftId);
              return s ? overlaps(chosen, day, s, a.date) : false;
            }) : undefined;
            if (clash) {
              busy = true;
              note = `trùng giờ ${shiftById.get(clash.shiftId)?.name ?? ''} ${formatDayMonth(fromDateKey(clash.date))}`;
              break;
            }
            if (!note && sameDay.length) note = `đã có ${shiftById.get(sameDay[0].shiftId)?.name ?? 'ca'} ${formatDayMonth(fromDateKey(day))}`;
          }
          return {
            value: e.id,
            label: `${e.fullName} · ${week} ca tuần này${note ? ` · ${note}` : ''}`,
            disabled: busy && e.id !== employeeId,
            group: `${ROLE_SHORT[r]}${state?.role === r ? ' (đang thiếu)' : ''}`,
          };
        }),
    );
  }, [employees, assignments, shifts, shiftId, dates, state, weekFrom, employeeId]);

  return (
    <Modal
      open={Boolean(state)}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title="Phân công ca làm việc"
      description="Không xếp được nếu người đó đã có ca trùng giờ, kể cả ca qua đêm hôm trước."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button loading={mutation.isPending} onClick={() => mutation.mutate(undefined)}>Xác nhận phân công</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Ca làm việc" htmlFor="as-shift" required error={errors.shiftId}>
          <SelectInput id="as-shift" value={shiftId} invalid={Boolean(errors.shiftId)} onChange={(e) => { setShiftId(e.target.value); setErrors({}); }} placeholder="— Chọn ca —" options={shifts.map((s) => ({ value: s.id, label: `${s.name} (${s.startTime} – ${s.endTime})` }))} />
        </Field>
        <Field label="Nhân viên" htmlFor="as-emp" required error={errors.employeeId} hint="Người đã có ca trùng giờ trong ngày đã chọn bị làm mờ.">
          <SelectInput id="as-emp" value={employeeId} invalid={Boolean(errors.employeeId)} onChange={(e) => { setEmployeeId(e.target.value); setErrors({}); }} placeholder="— Chọn nhân viên —" options={employeeOptions} />
        </Field>
        {isWaiter ? (
          <Field label="Khu vực phụ trách" htmlFor="as-area" error={errors.areaId} hint="Yêu cầu hỗ trợ của khách ở khu này chỉ gửi cho phục vụ được gán; khu không ai gán thì mọi phục vụ trong ca đều thấy.">
            <SelectInput id="as-area" value={areaId} onChange={(e) => setAreaId(e.target.value)} placeholder="Không gán khu (thấy mọi khu)" options={areas.map((a) => ({ value: a.id, label: a.name }))} />
          </Field>
        ) : null}
        <Field label="Ngày làm việc trong tuần" required error={errors.dates} hint="Có thể chọn nhiều ngày; ngày đã qua không thể phân công">
          <div className="grid grid-cols-7 gap-1.5">
            {days.map((d) => {
              const key = toDateKey(d);
              const past = key < todayKey;
              const selected = dates.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={past}
                  aria-pressed={selected}
                  onClick={() => toggleDate(key)}
                  className={cn(
                    'rounded-item border px-1 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-35',
                    selected ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border-strong)] hover:border-[var(--accent)]',
                  )}
                >
                  <span className="block text-[12px] font-semibold">{WEEKDAYS_SHORT[d.getDay()]}</span>
                  <span className="block font-mono text-[12px]">{formatDayMonth(fromDateKey(key))}</span>
                </button>
              );
            })}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/** Đổi khu vực phụ trách của nhân viên phục vụ trong một ca (hôm nay hoặc sau này). */
function AreaModal({ state, areas, onClose }: { state: { id: string; label: string; areaId: string | null } | null; areas: { id: string; name: string }[]; onClose: () => void }) {
  const [areaId, setAreaId] = useState('');
  useEffect(() => {
    if (state) setAreaId(state.areaId ?? '');
  }, [state]);
  const mutation = useApiMutation(() => setAssignmentArea(state!.id, areaId || null), {
    invalidate: [qk.assignments],
    success: 'Đã cập nhật khu vực phụ trách',
    onSuccess: onClose,
  });
  return (
    <Modal
      open={Boolean(state)}
      onOpenChange={(o) => !o && onClose()}
      size="sm"
      title="Khu vực phụ trách"
      description={state?.label}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Hủy</Button>
          <Button loading={mutation.isPending} onClick={() => mutation.mutate(undefined)}>Lưu</Button>
        </>
      }
    >
      <Field label="Khu vực" htmlFor="area-edit" hint="Nhân viên đang mở trang Phục vụ sẽ thấy khu mới ngay.">
        <SelectInput id="area-edit" value={areaId} onChange={(e) => setAreaId(e.target.value)} placeholder="Không gán khu (thấy mọi khu)" options={areas.map((a) => ({ value: a.id, label: a.name }))} />
      </Field>
    </Modal>
  );
}

/* =========================================================== Lịch theo ca (mặc định) */

const ROLE_ORDER: RoleKey[] = ['waiter', 'kitchen', 'cashier', 'warehouse', 'manager'];
const ROLE_SHORT: Record<RoleKey, string> = { waiter: 'Phục vụ', kitchen: 'Bếp', cashier: 'Thu ngân', warehouse: 'Kho', manager: 'Quản lý' };
/** Chấm màu đầu tên theo bộ phận (bảng màu biểu đồ của khu Quản lý; không bộ phận nào dùng màu đỏ). */
const ROLE_TONE: Record<RoleKey, string> = {
  waiter: 'var(--chart-1)',
  kitchen: 'var(--chart-2)',
  cashier: 'var(--chart-3)',
  warehouse: 'var(--chart-4)',
  manager: 'var(--text-muted)',
};
/** Ô có quá số người này thì hiện "+n", bấm mở danh sách đủ. */
const CELL_LIMIT = 4;

/** Vị trí dính khi cuộn: dòng tiêu đề ngày dính trên, cột đầu dính trái. Khung cuộn có chiều cao giới hạn để dính được. */
const SCROLL_BOX = 'max-h-[calc(100vh-340px)] min-h-[360px] overflow-auto';

type Person = { a: ShiftAssignment; e: Employee };

function DayHead({ d, todayKey, corner }: { d: Date; todayKey: string; corner?: boolean }) {
  const key = toDateKey(d);
  const today = key === todayKey;
  return (
    <th
      className={cn(
        'sticky top-0 z-10 border-b border-l border-[var(--border)] px-2 py-2 text-center',
        today ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
        corner && 'z-20',
      )}
    >
      <span className="block text-[12.5px] font-semibold">{today ? 'Hôm nay' : WEEKDAYS_SHORT[d.getDay()]}</span>
      <span className="block font-mono text-[12px]">{formatDayMonth(d)}</span>
    </th>
  );
}

/**
 * Tình trạng đầu ô. Ngày đã qua: chỉ đếm người. Hôm nay / sau này:
 * - ô có người: đếm theo bộ phận + bộ phận hở giờ tô đỏ;
 * - ô trống còn hở giờ: hôm nay / ngày mai tô đỏ từng bộ phận, xa hơn chỉ một dòng xám "Chưa xếp người";
 * - ô trống nhưng giờ đã có người ở ca khác phủ (ví dụ Ca gãy nằm trong Ca sáng): không ghi gì.
 */
function CellStatus({ people, gaps, past, urgent, roleFilter }: { people: Person[]; gaps: RoleGap[]; past: boolean; urgent: boolean; roleFilter: RoleKey | '' }) {
  const count = (r: RoleKey) => people.filter((p) => p.e.role === r).length;
  const counted = ROLE_ORDER.filter((r) => count(r) > 0 && (!roleFilter || r === roleFilter));
  const shownGaps = past ? [] : gaps.filter((g) => !roleFilter || g.role === roleFilter);
  if (!past && people.length === 0 && shownGaps.length && !urgent) {
    return <p className="text-[12px] text-[var(--text-muted)]">Chưa xếp người</p>;
  }
  if (!counted.length && !shownGaps.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {counted.map((r) => (
        <span key={r} title={`${ROLE_SHORT[r]}: ${count(r)} người`} className="inline-flex items-center rounded-control bg-[var(--bg-subtle)] px-1.5 py-px text-[12px] font-semibold tabular-nums text-[var(--text-secondary)]">
          {ROLE_SHORT[r]} {count(r)}
        </span>
      ))}
      {shownGaps.map((g) => {
        const hours = g.whole ? '' : ` ${spansLabel(g.spans)}`;
        return (
          <span
            key={g.role}
            title={g.whole ? `Cả ca chưa có ai ở bộ phận ${ROLE_SHORT[g.role]}` : `Không có ai ở bộ phận ${ROLE_SHORT[g.role]} lúc ${spansLabel(g.spans)}`}
            className="inline-flex items-center rounded-control px-1.5 py-px text-[12px] font-semibold text-[var(--danger)]"
            style={{ background: DANGER_BG }}
          >
            Thiếu {ROLE_SHORT[g.role].toLowerCase()}{hours}
          </span>
        );
      })}
    </div>
  );
}

/** Người trong ô, chia theo bộ phận; mỗi tên có chấm màu bộ phận ở đầu. */
function PeopleGroups({ people, shift, d, past, areaName, onUnassign, onArea }: {
  people: Person[];
  shift: Shift;
  d: Date;
  past: boolean;
  areaName: (id: string | null) => string | null;
  onUnassign: (a: ShiftAssignment) => void;
  onArea: (a: ShiftAssignment, label: string) => void;
}) {
  const groups = ROLE_ORDER.map((r) => ({ r, list: people.filter((x) => x.e.role === r) })).filter((g) => g.list.length);
  return (
    <div className="space-y-1">
      {groups.map(({ r, list }) => (
        <ul key={r} className={cn('space-y-0.5 rounded-item bg-[var(--bg-subtle)] px-1.5 py-1', past && 'text-[var(--text-muted)]')} aria-label={ROLE_SHORT[r]}>
          {list.map(({ a, e }) => {
            const area = areaName(a.areaId);
            const short = e.fullName.split(' ').slice(-2).join(' ');
            return (
              <li key={a.id} className="group/name flex items-start gap-1.5 leading-tight">
                <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: ROLE_TONE[r] }} title={ROLE_SHORT[r]} aria-hidden />
                {e.role === 'waiter' && !past ? (
                  <button type="button" title="Đổi khu vực phụ trách" onClick={() => onArea(a, `${e.fullName} – ${shift.name} ${formatDayMonth(d)}`)} className="min-w-0 text-left hover:text-[var(--accent)] hover:underline">
                    <span className="block truncate">{short}</span>{area ? <span className="block truncate text-[12px] text-[var(--accent)]">{area}</span> : <span className="block text-[12px] text-[var(--text-muted)]">chưa gán khu</span>}
                  </button>
                ) : (
                  <span className="min-w-0" title={e.fullName}><span className="block truncate">{short}</span>{area ? <span className={cn('block truncate text-[12px]', !past && 'text-[var(--accent)]')}>{area}</span> : null}</span>
                )}
                {!past ? <UnassignButton label={`Hủy ${shift.name} của ${e.fullName}`} group="name" onClick={() => onUnassign(a)} /> : null}
              </li>
            );
          })}
        </ul>
      ))}
    </div>
  );
}

/**
 * Hàng = ca, cột = ngày (docs/thiet-ke/QUY_TAC_GIAO_DIEN.md, mục B9). Đường kẻ dọc giữa các ngày, cột hôm nay tô nền nhạt,
 * dòng ngày và cột tên ca dính khi cuộn. Mỗi ô: tình trạng (CellStatus), người chia theo bộ phận; quá 4 người thì "+n",
 * bấm mở danh sách đủ.
 */
function ShiftGrid({
  days,
  shifts,
  assignments,
  empById,
  gaps,
  roleFilter,
  areaName,
  todayKey,
  tomorrowKey,
  onAdd,
  onUnassign,
  onArea,
}: {
  days: Date[];
  shifts: Shift[];
  assignments: ShiftAssignment[];
  empById: Map<string, Employee>;
  gaps: Map<string, RoleGap[]>;
  roleFilter: RoleKey | '';
  areaName: (id: string | null) => string | null;
  todayKey: string;
  tomorrowKey: string;
  onAdd: (date: string, shiftId: string, role?: RoleKey) => void;
  onUnassign: (a: ShiftAssignment) => void;
  onArea: (a: ShiftAssignment, label: string) => void;
}) {
  const ordered = [...shifts].sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!ordered.length) return <p className="p-6 text-center text-[13.5px] text-[var(--text-muted)]">Chưa có ca làm việc nào — thêm ở tab Danh sách ca.</p>;
  return (
    <div className={SCROLL_BOX}>
      <table className="w-full min-w-[1040px] table-fixed border-separate border-spacing-0 text-[13px]">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 w-[140px] border-b border-r border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5 text-left text-[12.5px] font-semibold text-[var(--text-secondary)]">Ca</th>
            {days.map((d) => <DayHead key={toDateKey(d)} d={d} todayKey={todayKey} />)}
          </tr>
        </thead>
        <tbody>
          {ordered.map((s) => (
            <tr key={s.id}>
              <td className="sticky left-0 z-10 border-b border-r border-[var(--border)] bg-[var(--bg-surface)] px-3 py-2 align-top">
                <span className="flex items-center gap-1.5 font-semibold"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />{s.name}</span>
                <span className="font-mono text-[12px] text-[var(--text-muted)]">{s.startTime}–{s.endTime}</span>
              </td>
              {days.map((d) => {
                const key = toDateKey(d);
                const past = key < todayKey;
                const all = assignments
                  .filter((a) => a.shiftId === s.id && a.date === key)
                  .map((a) => ({ a, e: empById.get(a.employeeId) }))
                  .filter((x): x is Person => Boolean(x.e));
                const people = all.filter((x) => !roleFilter || x.e.role === roleFilter);
                const cellGaps = gaps.get(`${s.id}|${key}`) ?? [];
                // Giữ thứ tự bộ phận khi cắt bớt để "+n" luôn là những người cuối danh sách.
                const sorted = ROLE_ORDER.flatMap((r) => people.filter((x) => x.e.role === r));
                const shown = sorted.length > CELL_LIMIT ? sorted.slice(0, CELL_LIMIT - 1) : sorted;
                const hidden = sorted.length - shown.length;
                const groupProps = { shift: s, d, past, areaName, onUnassign, onArea };
                const missingRole = (roleFilter && cellGaps.some((g) => g.role === roleFilter) ? roleFilter : cellGaps[0]?.role) || roleFilter || undefined;
                return (
                  <td
                    key={key}
                    className={cn(
                      'group border-b border-l border-[var(--border)] px-1.5 py-1.5 align-top',
                      past && 'bg-[color-mix(in_srgb,var(--bg-subtle)_50%,transparent)]',
                      key === todayKey && 'bg-[color-mix(in_srgb,var(--accent-soft)_40%,transparent)]',
                    )}
                  >
                    <div className="min-h-[64px] space-y-1.5">
                      <CellStatus people={all} gaps={cellGaps} past={past} urgent={key === todayKey || key === tomorrowKey} roleFilter={roleFilter} />
                      <PeopleGroups people={shown} {...groupProps} />
                      {hidden > 0 ? (
                        <Popover.Root>
                          <Popover.Trigger asChild>
                            <button type="button" className="w-full rounded-item py-0.5 text-left text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]">
                              +{hidden} người
                            </button>
                          </Popover.Trigger>
                          <Popover.Portal>
                            <Popover.Content side="right" align="start" sideOffset={6} collisionPadding={12} className="z-[60] w-[240px] rounded-card border border-[var(--border)] bg-[var(--bg-surface)] p-2.5 text-[13px] shadow-overlay">
                              <p className="mb-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">{s.name} · {WEEKDAYS_SHORT[d.getDay()]} {formatDayMonth(d)} · {sorted.length} người</p>
                              <PeopleGroups people={sorted} {...groupProps} />
                            </Popover.Content>
                          </Popover.Portal>
                        </Popover.Root>
                      ) : null}
                      {!past ? (
                        <button
                          type="button"
                          aria-label={`Phân công ${s.name} ngày ${formatDayMonth(d)}`}
                          onClick={() => onAdd(key, s.id, missingRole)}
                          className="grid h-6 w-full place-items-center rounded-item border border-dashed border-[var(--border-strong)] text-[var(--text-muted)] opacity-0 transition-opacity hover:border-[var(--accent)] hover:text-[var(--accent)] focus:opacity-100 group-hover:opacity-100"
                        >
                          <Plus size={12} />
                        </button>
                      ) : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ShiftsPage;
