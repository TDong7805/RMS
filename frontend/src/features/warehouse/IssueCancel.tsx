import { useEffect, useState } from 'react';
import type { QueryKey } from '@tanstack/react-query';
import { Card } from '@/components/common/Card';
import { Field, TextArea } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { cancelIssue } from '@/api/warehouse-issues';
import { InfoItem } from '@/features/warehouse/parts';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import type { IssueDetail } from '@/types';

/**
 * #9: hủy phiếu xuất — HỦY chứ không xóa: phiếu còn trong lịch sử với trạng thái "Đã hủy", tồn trả lại kho,
 * giá vốn tính lại. Dùng chung cho trang chi tiết phiếu xuất (thủ kho) và Xem số liệu (Quản lý).
 */
export function CancelIssueDialog({ issue, open, onClose, invalidate }: {
  issue: IssueDetail;
  open: boolean;
  onClose: () => void;
  invalidate: QueryKey[];
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) {
      setReason('');
      setError('');
    }
  }, [open]);
  const mutation = useApiMutation(() => cancelIssue(issue.id, reason), {
    invalidate,
    success: () => `Đã hủy phiếu xuất ${issue.code}`,
    onFieldErrors: (f) => setError(f.reason ?? Object.values(f)[0] ?? ''),
    onSuccess: onClose,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={`Hủy phiếu xuất ${issue.code}?`}
      description={`${issue.lines.length} nguyên liệu (${formatCurrency(issue.value)}) sẽ được cộng trả lại tồn kho, giá vốn tính lại. Phiếu vẫn còn trong lịch sử với trạng thái "Đã hủy".`}
      cancelLabel="Đóng"
      confirmLabel="Hủy phiếu xuất"
      loading={mutation.isPending}
      onConfirm={() => {
        if (reason.trim().length < 5) {
          setError('Vui lòng nhập lý do hủy (ít nhất 5 ký tự)');
          return;
        }
        mutation.mutate(undefined);
      }}
    >
      <Field label="Lý do hủy" htmlFor="is-cancel" required error={error} hint={`${reason.length}/300 ký tự`}>
        <TextArea
          id="is-cancel"
          rows={2}
          maxLength={300}
          value={reason}
          invalid={Boolean(error)}
          onChange={(e) => {
            setReason(e.target.value);
            setError('');
          }}
          placeholder="VD: Xuất nhầm nguyên liệu, bếp trả lại"
        />
      </Field>
    </ConfirmDialog>
  );
}

/** Khung "Đã hủy" / lý do không hủy được, hiện dưới tiêu đề phiếu xuất. */
export function IssueCancelInfo({ issue }: { issue: IssueDetail }) {
  if (issue.status === 'cancelled') {
    return (
      <Card padded className="border-[var(--danger)]">
        <InfoItem label="Đã hủy">
          {issue.cancelReason} — {issue.cancelledBy ?? '—'}{issue.cancelledAt ? ` · ${formatDateTime(issue.cancelledAt)}` : ''}
        </InfoItem>
      </Card>
    );
  }
  if (!issue.canCancel && issue.cannotCancelReason) {
    return <p className="text-[12.5px] text-[var(--text-muted)]">Không hủy được phiếu xuất này: {issue.cannotCancelReason}</p>;
  }
  return null;
}
