import { thumb } from '@/lib/thumb';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EyeOff, Globe, Newspaper, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { BlockError, EmptyState } from '@/components/common/EmptyState';
import { SearchInput, SelectInput } from '@/components/common/Form';
import { ConfirmDialog } from '@/components/common/Modal';
import { PageHeader, Pagination, TableSkeleton, Toolbar, rowLink } from '@/components/common/PageParts';
import { RowActions } from '@/components/common/RowActions';
import { Segmented } from '@/components/common/Segmented';
import { POST_PAGE_SIZE, deletePost, setPostStatus } from '@/api/posts';
import { qk, usePosts } from '@/features/management/queries';
import { useApiMutation } from '@/hooks/use-api-mutation';
import { useDebounced } from '@/hooks/use-debounced';
import { cn } from '@/lib/cn';
import { POST_CATEGORY, POST_STATUS, formatDateTime } from '@/lib/labels';
import type { Post, PostCategory, PostStatus } from '@/types';

export function PostsPage() {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<PostCategory | 'all'>('all');
  const [status, setStatus] = useState<PostStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(keyword);
  const [toDelete, setToDelete] = useState<Post | null>(null);

  const list = usePosts({ keyword: debounced, category, status, page });
  useEffect(() => setPage(1), [debounced, category, status]);

  const statusMutation = useApiMutation((v: { id: string; status: PostStatus }) => setPostStatus(v.id, v.status), {
    invalidate: [qk.posts],
    success: (p) => (p.status === 'published' ? `Đã xuất bản “${p.title}”` : `Đã ẩn “${p.title}” khỏi website`),
  });
  const deleteMutation = useApiMutation((p: Post) => deletePost(p.id), {
    invalidate: [qk.posts],
    success: (_r, p) => `Đã xóa bài viết “${p.title}”`,
    onSuccess: () => setToDelete(null),
  });

  const counts = list.data?.counts;

  return (
    <AppShell meta={{ label: 'Bài viết', parent: 'Website' }}>
      <div className="min-w-0 space-y-4">
        <PageHeader
          title="Bài viết"
          description="Quản lý tin tức, ưu đãi và sự kiện hiển thị trên website nhà hàng."
          actions={<Button size="sm" leadingIcon={<Plus size={15} />} onClick={() => navigate('/quan-ly/bai-viet/them')}>Thêm bài viết</Button>}
        />

        <Card className="overflow-hidden">
          <Toolbar className="justify-between">
            <Segmented<PostStatus | 'all'>
              ariaLabel="Lọc theo trạng thái"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'Tất cả', count: counts?.all },
                { value: 'published', label: 'Đã xuất bản', count: counts?.published },
                { value: 'draft', label: 'Nháp', count: counts?.draft },
                { value: 'hidden', label: 'Đã ẩn', count: counts?.hidden },
              ]}
            />
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <SearchInput value={keyword} onChange={setKeyword} placeholder="Tìm tiêu đề, tóm tắt…" className="w-full sm:w-[240px]" />
              <SelectInput
                aria-label="Lọc theo chuyên mục"
                value={category === 'all' ? '' : category}
                onChange={(e) => setCategory((e.target.value || 'all') as PostCategory | 'all')}
                placeholder="Mọi chuyên mục"
                options={(Object.keys(POST_CATEGORY) as PostCategory[]).map((c) => ({ value: c, label: POST_CATEGORY[c] }))}
                className="w-full sm:w-[160px]"
              />
            </div>
          </Toolbar>

          {list.isError ? (
            <div className="p-5"><BlockError onRetry={() => void list.refetch()} retrying={list.isFetching} /></div>
          ) : list.isLoading || !list.data ? (
            <TableSkeleton rows={4} cols={3} />
          ) : list.data.items.length === 0 ? (
            <div className="p-5">
              <EmptyState icon={Newspaper} title="Không tìm thấy bài viết" description="Bài viết không tồn tại hoặc không khớp điều kiện tìm kiếm." />
            </div>
          ) : (
            <div className={list.isFetching ? 'opacity-60 transition-opacity' : ''}>
              <ul className="divide-y divide-[var(--border)]">
                {list.data.items.map((p) => {
                  // #38: bấm cả dòng mở trang sửa; nút Sửa / menu ⋯ trong dòng vẫn chạy việc riêng.
                  const link = rowLink(() => navigate(`/quan-ly/bai-viet/${p.id}/sua`));
                  return (
                  <li key={p.id} onClick={link.onClick} className={cn(link.className, 'flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5')}>
                    <div className="grid h-[72px] w-full shrink-0 place-items-center overflow-hidden rounded-item bg-[var(--accent-soft)] text-[var(--accent)] sm:w-[120px]">
                      {p.coverImage ? <img src={thumb(p.coverImage, 160)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Newspaper size={22} strokeWidth={1.6} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={POST_STATUS[p.status].variant}>{POST_STATUS[p.status].label}</Badge>
                        <Badge variant="neutral">{POST_CATEGORY[p.category]}</Badge>
                      </div>
                      <button type="button" onClick={() => navigate(`/quan-ly/bai-viet/${p.id}/sua`)} className="mt-1 block max-w-full truncate text-left text-[15px] font-semibold hover:text-[var(--accent)]">
                        {p.title}
                      </button>
                      <p className="line-clamp-1 text-[13px] text-[var(--text-secondary)]">{p.summary || 'Chưa có tóm tắt'}</p>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        {p.author} · cập nhật {formatDateTime(p.updatedAt)}
                        {p.publishedAt ? ` · xuất bản ${formatDateTime(p.publishedAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 justify-end">
                      <RowActions quiet
                        name={p.title}
                        onPrimary={() => navigate(`/quan-ly/bai-viet/${p.id}/sua`)}
                        items={[
                          p.status === 'published'
                            ? { label: 'Ẩn bài viết', icon: <EyeOff size={15} />, disabled: statusMutation.isPending, onSelect: () => statusMutation.mutate({ id: p.id, status: 'hidden' }) }
                            : { label: 'Xuất bản', icon: <Globe size={15} />, disabled: statusMutation.isPending, onSelect: () => statusMutation.mutate({ id: p.id, status: 'published' }) },
                          { label: 'Xóa bài viết', icon: <Trash2 size={15} />, danger: true, onSelect: () => setToDelete(p) },
                        ]}
                      />
                    </div>
                  </li>
                  );
                })}
              </ul>
              <Pagination page={list.data.page} pageCount={list.data.pageCount} total={list.data.total} pageSize={POST_PAGE_SIZE} onChange={setPage} unit="bài viết" />
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Xóa bài viết?"
        description={`“${toDelete?.title}” sẽ bị xóa vĩnh viễn. Nếu chỉ muốn tạm gỡ khỏi website, hãy chọn “Ẩn”.`}
        confirmLabel="Xóa bài viết"
        loading={deleteMutation.isPending}
        onConfirm={() => toDelete && deleteMutation.mutate(toDelete)}
      />
    </AppShell>
  );
}

export default PostsPage;
