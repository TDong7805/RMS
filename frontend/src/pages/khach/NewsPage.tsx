import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { POST_CATEGORY_LABEL, type PublicPostCategory } from '@/api/public-site';
import { PageBanner, SiteEmpty, SiteError, SiteSkeleton } from '@/features/public-site/parts';
import { PostCard } from '@/features/public-site/posts';
import { usePublicPosts } from '@/features/public-site/queries';
import { cn } from '@/lib/cn';

const FILTERS: { id: '' | PublicPostCategory; label: string }[] = [
  { id: '', label: 'Tất cả' },
  { id: 'promotion', label: POST_CATEGORY_LABEL.promotion },
  { id: 'event', label: POST_CATEGORY_LABEL.event },
  { id: 'news', label: POST_CATEGORY_LABEL.news },
];

/**
 * /tin-tuc — Tin tức & Ưu đãi: mọi bài ĐÃ XUẤT BẢN ở Quản lý bài viết, mới nhất trước, lọc theo chuyên mục.
 * Bài nháp / đã ẩn không hiện; quản lý ẩn bài thì bài biến mất khỏi website (link cũ báo "đã được gỡ").
 */
export default function NewsPage() {
  const [category, setCategory] = useState<'' | PublicPostCategory>('');
  const q = usePublicPosts(category, 50);
  return (
    <>
      <PageBanner title="Tin tức & ưu đãi" subtitle="Ưu đãi, sự kiện và chuyện mới ở nhà hàng." />
      <section className="mx-auto max-w-[1440px] px-5 py-14 md:px-14 md:py-20">
        <div className="mb-12 flex flex-wrap gap-2" role="tablist" aria-label="Chuyên mục">
          {FILTERS.map((f) => (
            <button
              key={f.id || 'all'}
              type="button"
              role="tab"
              aria-selected={category === f.id}
              onClick={() => setCategory(f.id)}
              className={cn(
                'inline-flex min-h-[44px] items-center rounded-[2px] border px-5 text-[15px] font-semibold transition-colors',
                category === f.id
                  ? 'border-[var(--bt-coal)] bg-[var(--bt-coal)] text-[var(--bt-on-coal)]'
                  : 'border-[var(--site-border)] text-[var(--site-text)] hover:border-[var(--bt-coal)]',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {q.isError ? (
          <SiteError onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : q.isLoading ? (
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <SiteSkeleton key={i} className="aspect-[4/5]" />)}</div>
        ) : !q.data?.length ? (
          <SiteEmpty icon={Newspaper} title="Chưa có bài viết" description={category ? 'Chuyên mục này chưa có bài nào.' : 'Nhà hàng sẽ cập nhật ưu đãi và sự kiện tại đây.'} />
        ) : (
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
            {q.data.map((p) => <PostCard key={p.slug} post={p} level={2} />)}
          </div>
        )}
      </section>
    </>
  );
}
