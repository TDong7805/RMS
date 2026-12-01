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
        <div className="relative mb-5 aspect-[4/3] overflow-hidden rounded-[2px] bg-[var(--bt-coal)]">
          <img src={post.coverImage} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]" />
        </div>
      ) : null}
      <div className={post.coverImage ? 'flex flex-1 flex-col' : 'flex flex-1 flex-col border-t-[3px] border-[var(--bt-coal)] pt-5'}>
        <p className="flex items-center gap-2.5 text-[14px] text-[var(--site-muted)]">
          <span className="rounded-[2px] bg-[var(--bt-coal)] px-2 py-0.5 text-[13px] font-semibold text-[var(--bt-on-coal)]">{label}</span>
          {postDate(post.publishedAt)}
        </p>
        <Title className="site-display mt-3 text-[28px] leading-[1.08] text-[var(--site-text)] underline-offset-[5px] group-hover:underline">{post.title}</Title>
        {post.summary ? <p className="mt-3 line-clamp-3 text-[15.5px] leading-relaxed text-[var(--site-muted)]">{post.summary}</p> : null}
        <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[15px] font-semibold text-[var(--site-primary)]">
          Đọc tiếp <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}
