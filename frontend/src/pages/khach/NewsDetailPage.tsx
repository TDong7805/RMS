import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, FileX2 } from 'lucide-react';
import { POST_CATEGORY_LABEL } from '@/api/public-site';
import { SiteEmpty, SiteError, SiteImage, SiteSkeleton } from '@/features/public-site/parts';
import { PostCard, postDate } from '@/features/public-site/posts';
import { usePublicPost, usePublicPosts } from '@/features/public-site/queries';
import { usePageTitle } from '@/features/public-site/usePageTitle';
import { BusinessError } from '@/lib/common';
import { GoldDust, RiseText } from '@/features/public-site/home/effects';

/**
 * /tin-tuc/:slug — một bài viết đã xuất bản. Nội dung là văn bản thuần (giữ xuống dòng, không chạy HTML).
 * Bài nháp / đã ẩn / đã xóa → "Bài viết đã được gỡ". Cuối bài: nút Đặt bàn + 3 bài khác.
 */
export default function NewsDetailPage() {
  const { slug = '' } = useParams();
  const q = usePublicPost(slug);
  const others = usePublicPosts('', 4);
  const post = q.data;
  usePageTitle(post ? post.title : q.isError ? 'Bài viết đã được gỡ' : 'Tin tức & ưu đãi');

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [post]);

  if (q.isLoading) {
    return <div className="site-container max-w-[820px] py-16"><SiteSkeleton className="aspect-[16/9]" /><SiteSkeleton className="mt-6 h-40" /></div>;
  }
  if (q.isError || !post) {
    const gone = q.error instanceof BusinessError && q.error.status === 404;
    return (
      <div className="site-container py-20">
        {gone || !q.isError ? (
          <SiteEmpty
            icon={FileX2}
            title="Bài viết đã được gỡ"
            description="Bài viết không còn hoặc chưa được nhà hàng đăng."
            action={<Link to="/tin-tuc" className="site-btn site-btn-primary">Xem tin tức khác</Link>}
          />
        ) : (
          <SiteError onRetry={() => void q.refetch()} retrying={q.isFetching} />
        )}
      </div>
    );
  }

  const more = (others.data ?? []).filter((p) => p.slug !== post.slug).slice(0, 3);
  return (
    <article>
      <header className="site-ph relative overflow-hidden text-[var(--site-on-dark)]">
        <GoldDust density={5} />
        <div className="relative z-[2] mx-auto max-w-[920px] px-5 pb-16 pt-14 text-center md:px-10 md:pb-24 md:pt-20">
          <Link to="/tin-tuc" className="inline-flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.16em] text-[var(--site-on-dark-muted)] underline-offset-4 hover:text-[var(--site-gold-light)] hover:underline">
            <ArrowLeft size={15} aria-hidden /> Tin tức & ưu đãi
          </Link>
          <p className="mt-8 flex flex-wrap items-center justify-center gap-3 text-[12.5px] font-semibold uppercase tracking-[0.18em] text-[var(--site-on-dark-muted)]">
            <span className="text-[var(--site-gold)]">{POST_CATEGORY_LABEL[post.category]}</span>
            <span className="h-px w-6 bg-[var(--site-gold-line)]" aria-hidden />
            {postDate(post.publishedAt)}
          </p>
          <h1 className="site-display mt-5 text-[clamp(40px,5.6vw,80px)] leading-[1.06]"><RiseText text={post.title} delay={100} step={55} /></h1>
          {post.summary ? <p className="site-copy mx-auto mt-6 max-w-[60ch] text-[var(--site-on-dark-muted)]">{post.summary}</p> : null}
          <div className="site-ornament mx-auto mt-9 w-fit" aria-hidden><i /></div>
        </div>
      </header>
      <div className="mx-auto max-w-[920px] px-5 py-14 md:px-10 md:py-20">
        {post.coverImage ? <SiteImage src={post.coverImage} alt={post.title} eager className="mb-14 aspect-[16/9] w-full rounded-[var(--site-radius)] object-cover" /> : null}
        <div className="mx-auto max-w-[68ch] whitespace-pre-line text-[18px] leading-[1.85] text-[var(--site-text)]">{post.content}</div>
        <div className="mx-auto mt-16 flex max-w-[68ch] flex-wrap items-center justify-between gap-4 border-t border-[var(--site-border)] pt-8">
          <p className="site-display text-[22px] italic text-[var(--site-muted)]">Muốn thử ngay? Giữ bàn trước để nhà hàng chuẩn bị chu đáo.</p>
          <Link to="/#dat-ban" className="site-btn site-btn-primary"><CalendarCheck size={16} aria-hidden /> Đặt bàn</Link>
        </div>
      </div>
      {more.length ? (
        <section className="border-t border-[var(--site-border)] bg-[var(--site-surface-2)] py-20 md:py-28">
          <div className="site-container">
            <p className="site-eyebrow">Đọc tiếp</p>
            <h2 className="site-display mt-5 text-[40px] md:text-[54px]">Bài viết khác</h2>
            <div className="mt-10 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((p) => <PostCard key={p.slug} post={p} />)}
            </div>
          </div>
        </section>
      ) : null}
    </article>
  );
}
