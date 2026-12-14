import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SendHorizontal } from 'lucide-react';
import { getTableChat, readTableChat, sendTableChat } from '@/api/ordering';
import { Button } from '@/components/common/Button';
import { controlClass } from '@/components/common/Form';
import { cn } from '@/lib/cn';
import { ValidationError } from '@/lib/common';
import type { StaffChat } from '@/types';

/*
 * "Nhắn nhà hàng" (V37) phía thu ngân: khung tin nhắn của một bàn. Đang mở khung → tin của khách được đánh dấu đã xem
 * (khách thấy "Đã xem"). Câu trả lời nhanh + gõ tự do. Thu ngân điều phục vụ bằng bộ đàm.
 */

const CHAT_KEY = (tableId: string) => ['thu-ngan', 'chat', tableId] as const;
const QUICK = ['Nhân viên đến ngay ạ', 'Dạ, bếp đang làm món ạ', 'Vâng ạ'];
const BODY_MAX = 200;
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

export function TableChat({ tableId, className }: { tableId: string; className?: string }) {
  const qc = useQueryClient();
  const chat = useQuery({ queryKey: CHAT_KEY(tableId), queryFn: () => getTableChat(tableId), refetchInterval: 10_000 });
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const put = (c: StaffChat) => {
    qc.setQueryData(CHAT_KEY(tableId), c);
    void qc.invalidateQueries({ queryKey: ['thu-ngan', 'floor'] });
    void qc.invalidateQueries({ queryKey: ['thu-ngan', 'messages'] });
  };
  const { mutate: markRead } = useMutation({ mutationFn: () => readTableChat(tableId), onSuccess: put });
  const send = useMutation({
    mutationFn: (body: string) => sendTableChat(tableId, body),
    onSuccess: (c) => { put(c); setText(''); setError(''); },
    onError: (e) => {
      if (e instanceof ValidationError) setError(Object.values(e.fields)[0] ?? e.message);
      else toast.error(e instanceof Error ? e.message : 'Chưa gửi được tin nhắn');
    },
  });

  const unread = chat.data?.unread ?? 0;
  const count = chat.data?.messages.length ?? 0;
  useEffect(() => {
    if (unread > 0) markRead();
  }, [unread, markRead]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [count]);

  if (!chat.data || count === 0) return null;
  const msgs = chat.data.messages;
  const staff = msgs.filter((m) => m.sender === 'staff');
  const lastStaff = staff[staff.length - 1];
  const submit = (v: string) => {
    const body = v.trim();
    if (body && !send.isPending) send.mutate(body);
  };

  return (
    <section className={cn('rounded-[8px] border-2 border-[var(--accent)] bg-[var(--bg-surface)]', className)} aria-label={`Tin nhắn bàn ${chat.data.tableCode}`}>
      <h3 className="border-b border-[var(--border)] px-3 py-2 text-[13px] font-semibold text-[var(--accent)]">Khách nhắn</h3>
      <div ref={listRef} className="flex max-h-64 flex-col gap-1.5 overflow-y-auto px-3 py-2" aria-live="polite">
        {msgs.map((m) => {
          if (m.sender === 'system') {
            return <p key={m.id} className="self-center text-center text-[12px] text-[var(--text-muted)]">{m.body} · {hhmm(m.createdAt)}</p>;
          }
          const guest = m.sender === 'customer';
          return (
            <div key={m.id} className={cn('flex max-w-[85%] flex-col', guest ? 'items-start self-start' : 'items-end self-end')}>
              <p className={cn('whitespace-pre-wrap break-words rounded-[8px] px-3 py-1.5 text-[13.5px] leading-[1.4]', guest ? 'bg-[var(--accent-soft)] font-medium text-[var(--text-primary)]' : m.sender === 'auto' ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]' : 'bg-[var(--accent)] text-[var(--accent-contrast)]')}>{m.body}</p>
              <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                {m.sender === 'auto' ? 'Tự trả lời · ' : m.sender === 'staff' ? `${m.staffName ?? 'Thu ngân'} · ` : ''}{hhmm(m.createdAt)}
                {m.id === lastStaff?.id ? (m.read ? ' · Khách đã xem' : ' · Đã gửi') : ''}
              </span>
            </div>
          );
        })}
      </div>
      <div className="space-y-2 border-t border-[var(--border)] p-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <Button key={q} variant="outline" size="sm" className="h-11" disabled={send.isPending} onClick={() => submit(q)}>{q}</Button>
          ))}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(text); }}>
          <label className="min-w-0 flex-1">
            <span className="sr-only">Trả lời khách</span>
            <input value={text} maxLength={BODY_MAX} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder="Trả lời khách…" className={cn(controlClass(Boolean(error)), 'h-11 px-3')} />
          </label>
          <Button type="submit" className="h-11 w-11 shrink-0 px-0" aria-label="Gửi trả lời" loading={send.isPending} disabled={!text.trim()}>
            {send.isPending ? null : <SendHorizontal size={18} />}
          </Button>
        </form>
        {error ? <p className="text-[12.5px] text-[var(--danger-text)]">{error}</p> : null}
      </div>
    </section>
  );
}
