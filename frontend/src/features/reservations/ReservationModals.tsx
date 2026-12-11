import { CalendarClock, Phone, Users } from 'lucide-react';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { DetailRow } from '@/components/common/PageParts';
import { Skeleton } from '@/components/common/Skeleton';
import { useAreas, useTables } from '@/features/management/queries';
import { RESERVATION_SOURCE, RESERVATION_STATUS, formatDateTime } from '@/lib/labels';
import type { Reservation } from '@/types';

/* =========================================================== Chi tiết (Quản lý chỉ xem — chốt 09/12) */

export interface ReservationDetailModalProps {
  reservation: Reservation | null;
  loading?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Quản lý chỉ xem lịch đặt bàn; thu ngân nhận, xếp bàn và đổi trạng thái tại quầy. */
export function ReservationDetailModal({ reservation, loading, open, onOpenChange }: ReservationDetailModalProps) {
  const { data: areas = [] } = useAreas();
  const { data: tables = [] } = useTables();

  const r = reservation;
  const area = r ? areas.find((a) => a.id === r.areaId) : undefined;
  const table = r?.tableId ? tables.find((t) => t.id === r.tableId) : undefined;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={r ? `Chi tiết đặt bàn ${r.code}` : 'Chi tiết đặt bàn'}
      description={r ? `Tạo lúc ${formatDateTime(r.createdAt)} · nguồn ${RESERVATION_SOURCE[r.source]}` : undefined}
      footer={
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          Đóng
        </Button>
      }
    >
      {loading || !r ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-4 w-full rounded-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <InfoChip icon={<CalendarClock size={15} />} label="Thời gian" value={formatDateTime(r.dateTime)} />
            <InfoChip icon={<Users size={15} />} label="Số khách" value={`${r.guests} người`} />
            <InfoChip icon={<Phone size={15} />} label="Điện thoại" value={r.phone} />
          </div>
          <dl>
            <DetailRow label="Trạng thái">
              <Badge variant={RESERVATION_STATUS[r.status].variant}>{RESERVATION_STATUS[r.status].label}</Badge>
            </DetailRow>
            <DetailRow label="Khách hàng">{r.customerName}</DetailRow>
            <DetailRow label="Khu vực">{area?.name ?? '—'}</DetailRow>
            <DetailRow label="Bàn">
              {table ? `${table.code} (${table.seats} ghế)` : <span className="text-[var(--text-muted)]">Chưa xếp bàn</span>}
            </DetailRow>
            <DetailRow label="Ghi chú">{r.note || <span className="text-[var(--text-muted)]">Không có</span>}</DetailRow>
            <DetailRow label="Cập nhật lần cuối">{formatDateTime(r.updatedAt)}</DetailRow>
          </dl>
          <p className="mt-3 rounded-item bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">
            Thu ngân xác nhận, xếp bàn và đổi lịch cho khách tại quầy.
          </p>
        </>
      )}
    </Modal>
  );
}

function InfoChip({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-item bg-[var(--bg-subtle)] px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-muted)]">
        {icon}
        {label}
      </p>
      <p className="mt-0.5 truncate font-mono text-[13px] font-semibold text-[var(--text-primary)]">{value}</p>
    </div>
  );
}
