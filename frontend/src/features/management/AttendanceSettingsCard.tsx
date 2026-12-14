import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { ArrowRight, Wifi } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Segmented } from '@/components/common/Segmented';
import { TextInput } from '@/components/common/Form';
import { SettingRow, SettingsSaveBar, SettingsSection, UnitInput } from '@/components/common/SettingsParts';
import { Skeleton } from '@/components/common/Skeleton';
import { ATTENDANCE_SETTINGS_KEY, getAttendanceSettings, saveAttendanceSettings } from '@/api/attendance-admin';
import { useDraft } from '@/hooks/use-draft';
import { ValidationError } from '@/lib/common';

/**
 * Cấu hình hệ thống → Chấm công: mạng của quán (IP / dải mạng được chấm công), vào ca sớm tối đa, độ chặt so khớp khuôn mặt,
 * số ngày giữ ảnh chấm công.
 */
export function AttendanceSettingsCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ATTENDANCE_SETTINGS_KEY, queryFn: getAttendanceSettings });
  const d = useDraft(q.data, (x) => ({
    allowedNetworks: x.allowedNetworks,
    earlyMinutes: String(x.earlyMinutes),
    faceThreshold: String(x.faceThreshold).replace('.', ','),
    faceThresholdCounter: String(x.faceThresholdCounter).replace('.', ','),
    photoRetentionDays: String(x.photoRetentionDays),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: () => {
      const f = d.draft!;
      return saveAttendanceSettings({
        allowedNetworks: f.allowedNetworks,
        earlyMinutes: Number(f.earlyMinutes),
        faceThreshold: Number(f.faceThreshold.replace(',', '.')),
        faceThresholdCounter: Number(f.faceThresholdCounter.replace(',', '.')),
        photoRetentionDays: Number(f.photoRetentionDays),
      });
    },
    onSuccess: (data) => { qc.setQueryData(ATTENDANCE_SETTINGS_KEY, data); d.commit(data); setErrors({}); toast.success('Đã lưu cấu hình chấm công'); },
    onError: (e) => (e instanceof ValidationError ? setErrors(e.fields) : toast.error(e instanceof Error ? e.message : 'Không lưu được')),
  });

  if (!d.draft) return <Skeleton className="h-72" />;
  const f = d.draft;
  const set = (k: keyof typeof f, v: string) => { d.set({ [k]: v }); setErrors((e) => ({ ...e, [k]: '' })); };
  const addCurrentIp = () => {
    const ip = q.data?.currentIp;
    if (!ip) return;
    const list = f.allowedNetworks.split(/[,;\s]+/).filter(Boolean);
    if (list.includes(ip)) return toast.info('Mạng đang dùng đã có trong danh sách');
    set('allowedNetworks', [...list, ip].join(', '));
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        title="Chấm công bằng khuôn mặt"
        description="Phục vụ, thu ngân, bếp tự chấm công trên điện thoại: phải dùng mạng của quán, có ca được phân và khuôn mặt khớp ảnh đã duyệt."
        action={
          <Link to="/quan-ly/nhan-vien/khuon-mat" className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--accent)] hover:underline">
            Duyệt khuôn mặt nhân viên <ArrowRight size={13} />
          </Link>
        }
      >
        <SettingRow
          stacked
          label="Mạng wifi của quán"
          description="Chỉ cho chấm công khi điện thoại bắt wifi của quán. Đang ở quán thì bấm “Thêm mạng đang dùng”. Để trống là không kiểm tra mạng."
          htmlFor="att-nets"
          error={errors.allowedNetworks}
        >
          <TextInput id="att-nets" value={f.allowedNetworks} invalid={Boolean(errors.allowedNetworks)} placeholder="Không kiểm tra mạng" onChange={(e) => set('allowedNetworks', e.target.value)} />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12.5px]">
            <Button type="button" size="sm" variant="outline" leadingIcon={<Wifi size={14} />} onClick={addCurrentIp}>Thêm mạng đang dùng</Button>
            <span className="text-[var(--text-muted)]">Nếu nhân viên đang ở quán mà bị báo sai mạng (thường sau khi tắt mở lại cục wifi), bấm lại nút này.</span>
          </div>
        </SettingRow>
        <SettingRow label="Vào ca sớm tối đa" description="Chấm công vào ca sớm hơn giờ bắt đầu ca tối đa bao nhiêu phút (0–180)." htmlFor="att-early" error={errors.earlyMinutes}>
          <UnitInput unit="phút">
            <TextInput id="att-early" type="number" min={0} max={180} value={f.earlyMinutes} invalid={Boolean(errors.earlyMinutes)} onChange={(e) => set('earlyMinutes', e.target.value)} className="w-[96px]" />
          </UnitInput>
        </SettingRow>
        <SettingRow
          label="Độ chặt khi nhận khuôn mặt – phục vụ"
          description="Chặt thì khó bị người khác chấm hộ, nhưng đôi khi phải chụp lại."
          error={errors.faceThreshold}
        >
          <StrictnessPicker label="Độ chặt khi nhận khuôn mặt – phục vụ" levels={WAITER_LEVELS} value={f.faceThreshold} onChange={(v) => set('faceThreshold', v)} />
        </SettingRow>
        <SettingRow
          label="Độ chặt khi nhận khuôn mặt – thu ngân, bếp"
          description="Nên chặt hơn phục vụ. Ảnh hay video trên điện thoại đã bị chặn ở bước nhắm mắt, quay đầu, không phụ thuộc mức này."
          error={errors.faceThresholdCounter}
        >
          <StrictnessPicker label="Độ chặt khi nhận khuôn mặt – thu ngân, bếp" levels={COUNTER_LEVELS} value={f.faceThresholdCounter} onChange={(v) => set('faceThresholdCounter', v)} />
        </SettingRow>
        <SettingRow label="Giữ ảnh chấm công" description="Ảnh cũ hơn số ngày này tự xóa; giờ chấm công vẫn giữ (7–365)." htmlFor="att-days" error={errors.photoRetentionDays}>
          <UnitInput unit="ngày">
            <TextInput id="att-days" type="number" min={7} max={365} value={f.photoRetentionDays} invalid={Boolean(errors.photoRetentionDays)} onChange={(e) => set('photoRetentionDays', e.target.value)} className="w-[96px]" />
          </UnitInput>
        </SettingRow>
      </SettingsSection>
      <SettingsSaveBar dirty={d.dirty} saving={save.isPending} errorCount={Object.values(errors).filter(Boolean).length} onSave={() => save.mutate()} onDiscard={() => { d.reset(); setErrors({}); }} />
    </div>
  );
}

/* Mức độ chặt → ngưỡng gửi máy chủ (số nhỏ = chặt). Máy chủ nhận 0,3–0,7 (phục vụ) và 0,2–0,6 (thu ngân, bếp). */
type Level = { label: string; value: string };
const WAITER_LEVELS: Level[] = [{ label: 'Dễ', value: '0,5' }, { label: 'Vừa (nên dùng)', value: '0,4' }, { label: 'Chặt', value: '0,3' }];
const COUNTER_LEVELS: Level[] = [{ label: 'Dễ', value: '0,4' }, { label: 'Vừa (nên dùng)', value: '0,3' }, { label: 'Chặt', value: '0,2' }];

/** Ba mức thay cho ô số. Ngưỡng đang lưu không trùng mức nào (đặt tay từ trước) thì hiện thêm "Đang đặt riêng". */
function StrictnessPicker({ label, levels, value, onChange }: { label: string; levels: Level[]; value: string; onChange: (v: string) => void }) {
  const norm = (v: string) => String(Number(v.replace(',', '.'))).replace('.', ',');
  const current = norm(value);
  const known = levels.some((l) => l.value === current);
  const options = [
    ...levels.map((l) => ({ value: l.value, label: l.label })),
    ...(known ? [] : [{ value: current, label: `Đang đặt riêng (${current})` }]),
  ];
  return <Segmented ariaLabel={label} options={options} value={current} onChange={onChange} />;
}
