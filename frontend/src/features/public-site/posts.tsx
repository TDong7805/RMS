import { thumb } from '@/lib/thumb';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { POST_CATEGORY_LABEL, type PublicPost } from '@/api/public-site';

/** "27/11/2026" */
export const postDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');

/**
 * Thẻ một bài viết (Tin tức & ưu đãi) — dùng ở trang /tin-tuc và mục Bài viết khác. Bấm cả thẻ mở /tin-tuc/:slug.
 * Bài do Quản lý nhà hàng viết ở Quản lý bài viết; chỉ bài đã xuất bản mới tới được đây.
 * Chưa có ảnh bìa: thẻ chữ (ngày + tiêu đề + tóm tắt), không đặt khối thay ảnh.
 */
export function PostCard({ post, level = 3 }: { post: PublicPost; level?: 2 | 3 }) {
  const label = POST_CATEGORY_LABEL[post.category];
  const Title = level === 2 ? 'h2' : 'h3';
  return (
    <Link to={`/tin-tuc/${post.slug}`} className="group flex h-full flex-col">
      {post.coverImage ? (
        <div className="rb-post-media relative mb-6 aspect-[4/3] overflow-hidden rounded-[var(--site-radius)] bg-[var(--site-dark)]">
          <img src={thumb(post.coverImage, 960)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        </div>
      ) : null}
      <div className={post.coverImage ? 'flex flex-1 flex-col' : 'flex flex-1 flex-col border-t border-[var(--site-gold-line)] pt-6'}>
        <p className="flex items-center gap-3 text-[12.5px] font-semibold uppercase tracking-[0.16em] text-[var(--site-muted)]">
          <span className="text-[var(--site-primary)]">{label}</span>
          <span className="h-px w-5 bg-[var(--site-border)]" aria-hidden />
          {postDate(post.publishedAt)}
        </p>
        <Title className="site-display mt-3 text-[30px] leading-[1.1] text-[var(--site-text)] decoration-[var(--site-gold-line)] decoration-1 underline-offset-[6px] group-hover:underline">{post.title}</Title>
        {post.summary ? <p className="mt-3 line-clamp-3 text-[15.5px] leading-relaxed text-[var(--site-muted)]">{post.summary}</p> : null}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[14px] font-semibold tracking-[0.04em] text-[var(--site-primary)]">
          Đọc tiếp <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}
