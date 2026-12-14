import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck, FileX2 } from 'lucide-react';
import { POST_CATEGORY_LABEL } from '@/api/public-site';
import { SiteEmpty, SiteError, SiteImage, SiteSkeleton, useSiteData } from '@/features/public-site/parts';
import { PostCard, postDate } from '@/features/public-site/posts';
import { usePublicPost, usePublicPosts } from '@/features/public-site/queries';
import { BusinessError } from '@/lib/common';

/**
 * /tin-tuc/:slug — một bài viết đã xuất bản. Nội dung là văn bản thuần (giữ xuống dòng, không chạy HTML).
 * Bài nháp / đã ẩn / đã xóa → "Bài viết đã được gỡ". Cuối bài: nút Đặt bàn + 3 bài khác.
 */
export default function NewsDetailPage() {
  const { slug = '' } = useParams();
  const site = useSiteData();
  const q = usePublicPost(slug);
  const others = usePublicPosts('', 4);
  const post = q.data;

  useEffect(() => {
    if (post) document.title = `${post.title} — ${site.brand.name}`;
    window.scrollTo({ top: 0 });
  }, [post, site.brand.name]);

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
      <header className="bg-[var(--bt-coal)] text-[var(--bt-on-coal)]">
        <div className="mx-auto max-w-[1040px] px-5 pb-14 pt-14 md:px-14 md:pb-20 md:pt-20">
          <Link to="/tin-tuc" className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-semibold text-[var(--bt-on-coal-muted)] underline-offset-4 hover:text-[var(--bt-on-coal)] hover:underline">
            <ArrowLeft size={16} aria-hidden /> Tin tức & ưu đãi
          </Link>
          <h1 className="site-display mt-6 text-[clamp(40px,5.2vw,76px)] leading-[1.02]">{post.title}</h1>
          <p className="mt-6 flex flex-wrap items-center gap-3 text-[15px] text-[var(--bt-on-coal-muted)]">
            <span className="rounded-[2px] border border-[rgba(237,230,218,0.35)] px-2 py-0.5 text-[13px] font-semibold text-[var(--bt-on-coal)]">
              {POST_CATEGORY_LABEL[post.category]}
            </span>
            {postDate(post.publishedAt)}
          </p>
          {post.summary ? <p className="bt-copy mt-6 max-w-[60ch] text-[var(--bt-on-coal-muted)]">{post.summary}</p> : null}
        </div>
      </header>
      <div className="mx-auto max-w-[1040px] px-5 py-14 md:px-14">
        {post.coverImage ? <SiteImage src={post.coverImage} alt={post.title} eager className="mb-12 aspect-[16/9] w-full rounded-[2px] object-cover" /> : null}
        <div className="max-w-[68ch] whitespace-pre-line text-[18px] leading-[1.8] text-[var(--site-text)]">{post.content}</div>
        <div className="mt-14 flex max-w-[68ch] flex-wrap items-center justify-between gap-4 border-t border-[var(--site-border)] pt-8">
          <p className="text-[16px] text-[var(--site-muted)]">Muốn thử ngay? Giữ bàn trước để nhà hàng chuẩn bị chu đáo.</p>
          <Link to="/#dat-ban" className="bt-btn bt-btn-cta"><CalendarCheck size={17} aria-hidden /> Đặt bàn</Link>
        </div>
      </div>
      {more.length ? (
        <section className="bg-[var(--site-surface-2)] py-16 md:py-20">
          <div className="mx-auto max-w-[1440px] px-5 md:px-14">
            <h2 className="bt-display text-[clamp(44px,5vw,80px)]">Bài viết khác</h2>
            <div className="mt-10 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {more.map((p) => <PostCard key={p.slug} post={p} />)}
            </div>
          </div>
        </section>
      ) : null}
    </article>
  );
}
