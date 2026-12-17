import { thumb } from '@/lib/thumb';
import { useState } from 'react';
import { ExternalLink, UtensilsCrossed } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { ImageUpload, SearchInput, TextArea, TextInput, Toggle } from '@/components/common/Form';
import { Skeleton } from '@/components/common/Skeleton';
import { SettingRow, SettingsSaveBar, SettingsSection } from '@/components/common/SettingsParts';
import { getWebsiteContent, getWebsiteMenu, setWebsiteCategoryVisible, setWebsiteDishVisible, updateWebsiteContent } from '@/api/website';
import { ps } from '@/features/public-site/queries';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDraft } from '@/hooks/use-draft';
import { formatCurrency } from '@/lib/format';
import { formatDateTime } from '@/lib/labels';
import type { WebsiteContent, WebsiteContentInput } from '@/types';

/** Khóa query cấu hình website; lưu xong tải lại cả dữ liệu website công khai (nếu đang mở ở tab khác cùng trình duyệt). */
const wq = {
  content: ['website', 'content'] as const,
  menu: ['website', 'menu'] as const,
};

/**
 * Cấu hình hệ thống → mục "Website", theo website hiện tại ("Bếp than đêm"): Tiêu đề & bìa sách thực đơn · Giới thiệu quán ·
 * món hiện trên website. V36 (10/12/2026) bỏ hẳn các mục của trang chủ cũ: món đặc trưng, trải nghiệm, album, lời bếp trưởng,
 * ảnh cạnh form đặt bàn, mạng xã hội, bản đồ. Tên, logo, liên hệ, giờ mở cửa sửa ở mục Thông tin / Giờ hoạt động.
 */
export function WebsiteSettings() {
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-col gap-3 rounded-[var(--radius-card,14px)] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-[13px] text-[var(--text-secondary)]">
          Website lấy <b>tên, logo, địa chỉ, điện thoại, email</b> từ mục <b>Thông tin</b>, <b>giờ mở cửa</b> từ mục <b>Giờ hoạt động</b>,
          số tầng / bàn / chỗ ngồi từ <b>Sơ đồ bàn</b>. Số khách tối đa khi đặt online chỉnh ở <b>Đặt bàn → Cập nhật form</b>.
        </p>
        <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border border-[var(--border)] px-3 text-[13.5px] font-semibold hover:bg-[var(--bg-hover)]">
          <ExternalLink size={15} /> Xem website
        </a>
      </div>
      <WebsiteContentForm />
    </div>
  );
}

/* =========================================================== Nội dung */

type ContentDraft = WebsiteContentInput;

function WebsiteContentForm() {
  const query = useQuery({ queryKey: wq.content, queryFn: getWebsiteContent });
  const d = useDraft(query.data, (c: WebsiteContent): ContentDraft => {
    const { updatedAt, ...rest } = c;
    void updatedAt;
    return rest;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useApiMutation(updateWebsiteContent, {
    invalidate: [wq.content, ps.all],
    success: 'Đã lưu nội dung website',
    onFieldErrors: setErrors,
    onSuccess: (c) => { d.commit(c); setErrors({}); },
  });

  if (query.isError) return <BlockError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  if (!d.draft) return <Skeleton className="h-[720px]" />;
  const form = d.draft;

  const set = (key: keyof ContentDraft, value: string | null) => {
    d.set({ [key]: value } as Partial<ContentDraft>);
    setErrors((p) => ({ ...p, [key]: '' }));
  };
  const text = (key: keyof ContentDraft, label: string, opts: { description?: string; placeholder?: string; max?: number; wide?: boolean } = {}) => (
    <SettingRow label={label} description={opts.description} htmlFor={`wc-${key}`} error={errors[key]}>
      <TextInput id={`wc-${key}`} value={(form[key] as string) ?? ''} placeholder={opts.placeholder} maxLength={opts.max}
        invalid={Boolean(errors[key])} onChange={(e) => set(key, e.target.value)} className={opts.wide ? 'w-full @[600px]/settings:w-[380px]' : 'w-full @[600px]/settings:w-[280px]'} />
    </SettingRow>
  );
  const image = (key: keyof ContentDraft, label: string, description: string, opts: { wide?: boolean; large?: boolean } = {}) => (
    <SettingRow stacked label={label} description={description} error={errors[key]}>
      <div className={opts.wide ? 'max-w-[420px]' : 'max-w-[200px]'}>
        <ImageUpload value={form[key] as string | null} onChange={(v) => set(key, v)} onError={(m) => setErrors((p) => ({ ...p, [key]: m }))}
          aspect={opts.wide ? 'wide' : 'square'} large={opts.large} label="Tải ảnh" />
      </div>
    </SettingRow>
  );

  return (
    <div className="space-y-6">
      <SettingsSection title="Đầu trang chủ" description={query.data ? `Sửa lần cuối ${formatDateTime(query.data.updatedAt)}` : undefined}>
        {text('slogan', 'Khẩu hiệu', { description: 'Hiện dưới tên quán ở đầu trang chủ và ở tiêu đề tab trình duyệt.', placeholder: 'Bò Úc thượng hạng – nướng đúng độ chín', max: 200, wide: true })}
        {text('award', 'Danh hiệu / giải thưởng', { description: 'Hiện nhỏ phía trên tên quán ở đầu trang chủ. Để trống nếu không có.', placeholder: 'Michelin Selected 2026', max: 100 })}
        {image('heroImage', 'Ảnh đầu trang chủ', 'Ảnh ngang (16:9), phủ kín màn hình, tên quán chữ lớn nằm đè ở giữa — chọn ảnh món hoặc không gian có chủ thể rõ, không có chữ. Để trống thì dùng ảnh bìa ở mục Thông tin.', { wide: true, large: true })}
      </SettingsSection>

      <SettingsSection title="Giới thiệu quán" description="Mốc &quot;Quán&quot; trên trang chủ: tiêu đề chữ lớn, các đoạn giới thiệu, điểm nhấn và ảnh bên phải. Để trống tiêu đề và nội dung thì website ẩn mục này.">
        {text('aboutTitle', 'Tiêu đề', { placeholder: 'Câu chuyện Royal Beef', max: 150, wide: true })}
        <SettingRow stacked label="Nội dung" description={`${form.aboutContent.length}/5000 · xuống dòng để sang đoạn mới.`} htmlFor="wc-aboutContent" error={errors.aboutContent}>
          <TextArea id="wc-aboutContent" rows={6} maxLength={5000} value={form.aboutContent} invalid={Boolean(errors.aboutContent)}
            onChange={(e) => set('aboutContent', e.target.value)} />
        </SettingRow>
        <SettingRow stacked label="Điểm nhấn" description="Mỗi dòng một điểm, tối đa 6 dòng. Hiện thành 2 cột chữ đậm bên dưới đoạn giới thiệu." htmlFor="wc-aboutHighlights" error={errors.aboutHighlights}>
          <TextArea id="wc-aboutHighlights" rows={4} value={form.aboutHighlights} invalid={Boolean(errors.aboutHighlights)}
            placeholder={'Bò Úc nhập khẩu, ủ khô 21 ngày\nBếp mở – nướng than đá'} onChange={(e) => set('aboutHighlights', e.target.value)} />
        </SettingRow>
        {image('aboutImage', 'Ảnh', 'Ảnh dọc (4:5), không có chữ — ví dụ đầu bếp đang nướng ở bếp mở. Để trống thì dùng ảnh bìa ở mục Thông tin.')}
      </SettingsSection>

      <MenuVisibilityCard />

      <SettingsSaveBar dirty={d.dirty} saving={mutation.isPending} errorCount={Object.values(errors).filter(Boolean).length}
        onSave={() => mutation.mutate(form)} onDiscard={() => { d.reset(); setErrors({}); }} />
    </div>
  );
}

/* =========================================================== Thực đơn trên website */

function MenuVisibilityCard() {
  const query = useQuery({ queryKey: wq.menu, queryFn: getWebsiteMenu });
  const [keyword, setKeyword] = useState('');
  const invalidate = [wq.menu, ps.menu];
  const cat = useApiMutation(setWebsiteCategoryVisible, { invalidate, success: (_, v) => (v.visible ? 'Đã hiện danh mục trên website' : 'Đã ẩn danh mục khỏi website') });
  const dish = useApiMutation(setWebsiteDishVisible, { invalidate, success: (_, v) => (v.visible ? 'Đã hiện món trên website' : 'Đã ẩn món khỏi website') });

  const k = keyword.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  const match = (s: string) => !k || s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').includes(k);
  const categories = (query.data ?? [])
    .map((c) => ({ ...c, dishes: c.dishes.filter((d) => match(d.name) || match(d.code) || match(c.name)) }))
    .filter((c) => !k || c.dishes.length);

  return (
    <Card padded container className="min-w-0">
      <CardHeader
        title="Thực đơn trên website"
        icon={<UtensilsCrossed size={17} />}
        description="Bật hay tắt công tắc là lưu ngay, không cần bấm Lưu. Website chỉ hiện món đang bán của danh mục đang bật; tắt món ở đây không ngừng bán (trang gọi món QR không đổi)."
        actions={<SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm món…" className="w-full sm:w-[220px]" />}
      />
      <div className="mt-4">
        {query.isError ? (
          <BlockError onRetry={() => void query.refetch()} retrying={query.isFetching} />
        ) : !query.data ? (
          <Skeleton className="h-[320px]" />
        ) : !categories.length ? (
          <EmptyState icon={UtensilsCrossed} title={k ? 'Không tìm thấy món' : 'Chưa có danh mục món'} />
        ) : (
          <div className="grid gap-4 @[760px]/card:grid-cols-2">
            {categories.map((c) => (
              <section key={c.id} className="rounded-[var(--radius-item)] border border-[var(--border)]">
                <header className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="text-[12.5px] text-[var(--text-muted)]">
                      {c.dishes.length} món{!c.active ? ' · danh mục đang tắt (website không hiện)' : ''}
                    </p>
                  </div>
                  <Toggle checked={c.showOnWebsite} disabled={cat.isPending} label={`Hiện danh mục ${c.name} trên website`}
                    onChange={(v) => cat.mutate({ id: c.id, visible: v })} />
                </header>
                <ul className="divide-y divide-[var(--border)]">
                  {c.dishes.map((d) => {
                    const shown = c.active && c.showOnWebsite && d.status === 'selling' && d.showOnWebsite;
                    return (
                      <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                        {d.image ? <img src={thumb(d.image, 160)} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="h-9 w-9 shrink-0 rounded-md bg-[var(--bg-subtle)]" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px]">{d.name}</p>
                          <p className="text-[12px] text-[var(--text-muted)]">{d.code} · {formatCurrency(d.price)}</p>
                        </div>
                        {d.status !== 'selling' ? <Badge variant="neutral">Ngừng bán</Badge> : shown ? <Badge variant="accent">Đang hiện</Badge> : null}
                        <Toggle checked={d.showOnWebsite} disabled={dish.isPending} label={`Hiện ${d.name} trên website`}
                          onChange={(v) => dish.mutate({ id: d.id, visible: v })} />
                      </li>
                    );
                  })}
                  {!c.dishes.length ? <li className="px-4 py-3 text-[13px] text-[var(--text-muted)]">Chưa có món.</li> : null}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
