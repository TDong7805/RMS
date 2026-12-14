import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarSearch, ChevronRight, FilterX } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { SearchInput, SelectInput, TextInput } from '@/components/common/Form';
import { Segmented } from '@/components/common/Segmented';
import { DataTable, PageHeader, Pagination, TableSkeleton, Td, Th, Toolbar, rowLink } from '@/components/common/PageParts';
import { ReservationDetailModal } from '@/features/reservations/ReservationModals';
import { useAreas, useReservation, useReservationSummary, useReservations, useTables } from '@/features/management/queries';
import { useDebounced } from '@/hooks/use-debounced';
import { RESERVATION_PAGE_SIZE } from '@/api/reservations';
import { RESERVATION_STATUS } from '@/lib/labels';
import { toDateKey } from '@/lib/common';
import { cn } from '@/lib/cn';
import type { Reservation, ReservationFilter, ReservationStatus } from '@/types';

const STATUS_OPTIONS = (Object.keys(RESERVATION_STATUS) as ReservationStatus[]).map((s) => ({
  value: s,
  label: RESERVATION_STATUS[s].label,
}));

type Scope = 'upcoming' | 'past';

const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** "2026-12-09" → "Ngày mai · T4 09/12". */
function dayTitle(key: string, todayKey: string, tomorrowKey: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const short = `${DOW[new Date(y, m - 1, d).getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
  if (key === todayKey) return `Hôm nay · ${short}`;
  if (key === tomorrowKey) return `Ngày mai · ${short}`;
  return short;
}

// Giờ từ máy chủ là chuỗi ISO có múi giờ: luôn đổi sang giờ máy rồi mới lấy giờ / ngày (không cắt chuỗi).
const pad = (n: number) => String(n).padStart(2, '0');
const timeOf = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dateOf = (iso: string) => { const d = new Date(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const dayKeyOf = (iso: string) => toDateKey(new Date(iso));

/**
 * Lịch đặt bàn của Quản lý (sửa theo đánh giá 08/12/2026):
 * mặc định lịch sắp tới chia nhóm theo ngày, lịch cũ ở "Đã qua"; lịch đã qua ngày còn chờ = "Quá hạn".
 * Bấm cả dòng (hoặc Tab tới tên khách rồi Enter) để mở chi tiết; mũi tên › cuối dòng báo dòng bấm được.
 * Quản lý chỉ xem (chốt 09/12): thu ngân xác nhận, xếp bàn và đổi lịch tại quầy.
 */
export function ReservationsPage() {
  const [params, setParams] = useSearchParams();
  const initialView = params.get('xem');
  const [keyword, setKeyword] = useState('');
  const [date, setDate] = useState('');
  const [areaId, setAreaId] = useState('');
  const [status, setStatus] = useState<ReservationStatus | 'all'>(initialView === 'cho' || initialView === 'qua-han' ? 'pending' : 'all');
  const [scope, setScope] = useState<Scope>(initialView === 'qua-han' ? 'past' : 'upcoming');
  const [page, setPage] = useState(1);
  const debouncedKeyword = useDebounced(keyword);

  const [detailId, setDetailId] = useState<string | null>(null);

  const filter: ReservationFilter = { keyword: debouncedKeyword, date, areaId, status, scope, page };
  const list = useReservations(filter);
  const summary = useReservationSummary();
  const detail = useReservation(detailId);
  const { data: areas = [] } = useAreas();
  const { data: tables = [] } = useTables();

  // Mọi thay đổi bộ lọc đều quay về trang 1.
  useEffect(() => setPage(1), [debouncedKeyword, date, areaId, status, scope]);

  // Mở chi tiết từ thông báo: /dat-ban/lich-su?id=res-3
  useEffect(() => {
    const id = params.get('id');
    if (id) setDetailId(id);
  }, [params]);

  useEffect(() => {
    if (detailId && detail.isError) {
      toast.error('Nội dung này không còn tồn tại');
      closeDetail();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail.isError, detailId]);

  const closeDetail = () => {
    setDetailId(null);
    if (params.has('id')) {
      params.delete('id');
      setParams(params, { replace: true });
    }
  };

  const areaName = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const tableCode = useMemo(() => new Map(tables.map((t) => [t.id, t.code])), [tables]);
  const hasFilter = Boolean(keyword || date || areaId || status !== 'all');

  const now = new Date();
  const todayKey = toDateKey(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const tomorrowKey = toDateKey(tomorrow);

  // Chia nhóm theo ngày khi xem lịch sắp tới hoặc lọc một ngày; "Đã qua" là danh sách thường (mới nhất trước).
  const grouped = scope === 'upcoming' || Boolean(date);
  const groups = useMemo(() => {
    const out: { key: string; items: Reservation[] }[] = [];
    for (const r of list.data?.items ?? []) {
      const key = dayKeyOf(r.dateTime);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(r);
      else out.push({ key, items: [r] });
    }
    return out;
  }, [list.data]);

  const resetFilter = () => {
    setKeyword('');
    setDate('');
    setAreaId('');
    setStatus('all');
  };

  const showPending = () => { resetFilter(); setScope('upcoming'); setStatus('pending'); };
  const showOverdue = () => { resetFilter(); setScope('past'); setStatus('pending'); };
  const showToday = () => { resetFilter(); setDate(todayKey); };

  const s = summary.data;
  const isOverdue = (r: Reservation) => r.status === 'pending' && dayKeyOf(r.dateTime) < todayKey;

  const row = (r: Reservation) => {
    const overdue = isOverdue(r);
    const meta = RESERVATION_STATUS[r.status];
    return (
      <tr key={r.id} {...rowLink(() => setDetailId(r.id))} className="group cursor-pointer transition-colors hover:bg-[var(--bg-hover)]">
        <Td className="w-[1%] whitespace-nowrap">
          <p className="font-mono text-[15px] font-semibold tabular-nums">{timeOf(r.dateTime)}</p>
          {grouped ? null : <p className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">{dateOf(r.dateTime)}</p>}
        </Td>
        <Td>
          <button
            type="button"
            onClick={() => setDetailId(r.id)}
            aria-label={`Xem lịch đặt của ${r.customerName}, ${timeOf(r.dateTime)} ${dateOf(r.dateTime)}`}
            className="rounded-[4px] text-left font-semibold text-[var(--text-primary)] hover:text-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {r.customerName}
          </button>
          <p className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {r.phone} · {r.code}
          </p>
        </Td>
        <Td className="whitespace-nowrap">
          <span className="font-mono font-semibold tabular-nums">{r.guests}</span>
          <span className="ml-1 text-[12.5px] text-[var(--text-muted)]">khách</span>
        </Td>
        <Td>
          <p>{areaName.get(r.areaId) ?? '—'}</p>
          <p className={cn('text-[12px]', r.tableId ? 'text-[var(--text-muted)]' : 'font-medium text-[var(--warning)]')}>
            {r.tableId ? `Bàn ${tableCode.get(r.tableId) ?? '?'}` : 'Chưa xếp bàn'}
          </p>
        </Td>
        <Td>
          {overdue ? <Badge variant="danger">Quá hạn</Badge> : <Badge variant={meta.variant}>{meta.label}</Badge>}
        </Td>
        <Td className="w-10 pr-4 text-right">
          <ChevronRight
            size={18}
            aria-hidden
            className="inline text-[var(--text-muted)] transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-[var(--accent)]"
          />
        </Td>
      </tr>
    );
  };

  return (
    <AppShell meta={{ label: 'Lịch đặt bàn', parent: 'Vận hành' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Lịch đặt bàn"
          description="Lịch khách đặt qua website và tại quầy. Thu ngân xác nhận và xếp bàn cho khách; trang này để xem."
        />

        {/* Dải số liệu liền như Tổng quan; bấm ô để lọc danh sách. */}
        <Card className="overflow-hidden">
          <div className={cn('grid min-w-0 grid-cols-2 gap-px bg-[var(--border)]', s && s.overdue > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
            <StatCell label="Lịch hôm nay" value={s?.today} hint="chờ, đã xác nhận hoặc đã đến" onClick={showToday} />
            <StatCell label="Khách hôm nay" value={s?.guestsToday} hint="theo số khách lúc đặt" />
            <StatCell
              label="Chờ xác nhận"
              value={s?.pending}
              hint="từ hôm nay · thu ngân đang gọi xác nhận"
              tone={s && s.pending > 0 ? 'warning' : undefined}
              onClick={showPending}
            />
            {s && s.overdue > 0 ? (
              <StatCell label="Quá hạn" value={s.overdue} hint="đã qua ngày mà vẫn chờ, cần đóng lịch" tone="danger" onClick={showOverdue} />
            ) : null}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <Toolbar>
            <Segmented<Scope>
              ariaLabel="Xem lịch"
              value={scope}
              onChange={(v) => { setScope(v); setDate(''); }}
              options={[
                { value: 'upcoming', label: 'Sắp tới' },
                { value: 'past', label: 'Đã qua' },
              ]}
            />
            <SearchInput
              value={keyword}
              onChange={setKeyword}
              placeholder="Tìm tên khách, số điện thoại, mã đặt…"
              className="w-full sm:w-[280px]"
            />
            <TextInput
              type="date"
              aria-label="Chọn ngày"
              title="Chọn ngày"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full sm:w-[160px]"
            />
            <SelectInput
              aria-label="Lọc theo khu vực"
              value={areaId}
              onChange={(e) => setAreaId(e.target.value)}
              placeholder="Mọi khu vực"
              options={areas.map((a) => ({ value: a.id, label: a.name }))}
              className="w-full sm:w-[160px]"
            />
            <SelectInput
              aria-label="Lọc theo trạng thái"
              value={status === 'all' ? '' : status}
              onChange={(e) => setStatus((e.target.value || 'all') as ReservationStatus | 'all')}
              placeholder="Mọi trạng thái"
              options={STATUS_OPTIONS}
              className="w-full sm:w-[160px]"
            />
            {hasFilter ? (
              <Button variant="ghost" size="sm" leadingIcon={<FilterX size={14} />} onClick={resetFilter}>
                Xóa lọc
              </Button>
            ) : null}
          </Toolbar>

          {list.isError ? (
            <div className="p-5">
              <BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} />
            </div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton cols={6} />
          ) : list.data.items.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={CalendarSearch}
                title={hasFilter ? 'Không tìm thấy lịch đặt phù hợp' : scope === 'upcoming' ? 'Chưa có lịch đặt sắp tới' : 'Chưa có lịch đặt nào đã qua'}
                description={
                  hasFilter
                    ? 'Thử đổi từ khóa hoặc điều kiện lọc.'
                    : scope === 'upcoming'
                      ? 'Lịch khách đặt qua website hoặc thu ngân nhập tại quầy sẽ hiện ở đây.'
                      : 'Lịch đã qua ngày sẽ hiện ở đây.'
                }
                action={hasFilter ? <Button variant="outline" size="sm" onClick={resetFilter}>Xóa bộ lọc</Button> : undefined}
              />
            </div>
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              <DataTable minWidth={680}>
                <thead>
                  <tr>
                    {['Giờ', 'Khách hàng', 'Số khách', 'Khu vực / bàn', 'Trạng thái'].map((h) => (
                      <Th key={h} className="text-[12.5px] font-medium normal-case tracking-normal">{h}</Th>
                    ))}
                    <Th aria-label="Mở chi tiết" />
                  </tr>
                </thead>
                <tbody>
                  {grouped
                    ? groups.map((g) => {
                        const guests = g.items.reduce((sum, r) => sum + (['cancelled', 'no_show'].includes(r.status) ? 0 : r.guests), 0);
                        return (
                          <Fragment key={g.key}>
                            <tr>
                              <td colSpan={6} className="border-b border-[var(--border)] bg-[var(--bg-page)] px-5 py-2">
                                <span className={cn('text-[13.5px] font-semibold', g.key === todayKey ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]')}>
                                  {dayTitle(g.key, todayKey, tomorrowKey)}
                                </span>
                                <span className="ml-2 text-[12.5px] text-[var(--text-muted)]">
                                  {g.items.length} lịch · {guests} khách
                                </span>
                              </td>
                            </tr>
                            {g.items.map(row)}
                          </Fragment>
                        );
                      })
                    : list.data.items.map(row)}
                </tbody>
              </DataTable>
              <Pagination
                page={list.data.page}
                pageCount={list.data.pageCount}
                total={list.data.total}
                pageSize={RESERVATION_PAGE_SIZE}
                onChange={setPage}
                unit="lịch đặt"
              />
            </div>
          )}
        </Card>
      </div>

      <ReservationDetailModal
        open={Boolean(detailId)}
        onOpenChange={(open) => !open && closeDetail()}
        reservation={detail.data ?? null}
        loading={detail.isLoading}
      />
    </AppShell>
  );
}

function StatCell({ label, value, hint, tone, onClick }: {
  label: string; value: number | undefined; hint: string; tone?: 'warning' | 'danger'; onClick?: () => void;
}) {
  const body = (
    <>
      <p className="text-[13px] text-[var(--text-secondary)]">{label}</p>
      <p
        className={cn(
          'mt-1 font-mono text-[24px] font-semibold leading-tight tabular-nums',
          tone === 'warning' && 'text-[var(--warning)]',
          tone === 'danger' && 'text-[var(--danger)]',
          !tone && 'text-[var(--text-primary)]',
        )}
      >
        {value ?? '—'}
      </p>
      <p className="mt-0.5 truncate text-[12.5px] text-[var(--text-muted)]">{hint}</p>
    </>
  );
  const cls = 'min-w-0 bg-[var(--bg-surface)] px-4 py-3.5 text-left sm:px-5';
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(cls, 'transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]')}
    >
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export default ReservationsPage;
