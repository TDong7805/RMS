import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useReveal } from '../motion';
import { PostCard } from '../posts';
import { usePublicPosts } from '../queries';

/** Tin tức & ưu đãi mới nhất (3 bài đã xuất bản) trên nền ngà. Chưa có bài hoặc lỗi tải thì ẩn cả mục. */
export function HomeNews() {
  const posts = usePublicPosts('', 3);
  const reveal = useReveal<HTMLElement>(posts.data);
  if (!posts.data?.length) return null;

  return (
    <section ref={reveal} className="site-section border-t border-[var(--site-border)]" aria-labelledby="rb-news-title">
      <div className="site-container">
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div>
            <p className="site-eyebrow">Tin tức & ưu đãi</p>
            <h2 id="rb-news-title" className="site-display mt-5 text-[40px] md:text-[58px]">Có gì mới ở quán</h2>
          </div>
          <Link to="/tin-tuc" className="site-link">
            Xem tất cả <ArrowRight size={16} aria-hidden />
          </Link>
        </div>
        <ul className="mt-14 grid gap-x-8 gap-y-14 md:grid-cols-3">
          {posts.data.map((p, i) => (
            <li key={p.slug} className="rb-reveal" style={{ '--d': i } as CSSProperties}>
              <PostCard post={p} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
