import { KeyRound } from 'lucide-react';

/**
 * Mã bàn 4 số của lượt khách (V39, KT-14) trong bảng bàn của Thu ngân và Phục vụ. Chỉ hiện khi nhà hàng bật "Khách nhập mã bàn"
 * (máy chủ chỉ gửi tablePin lúc đó). Nhân viên đọc mã cho khách khi mở bàn; khách nhập một lần trên trang gọi món.
 */
export function TableCodeNote({ code }: { code: string | null | undefined }) {
  if (!code) return null;
  return (
    <div className="flex items-center gap-3 rounded-[8px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2.5">
      <KeyRound size={18} aria-hidden className="shrink-0 text-[var(--text-secondary)]" />
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] text-[var(--text-muted)]">Mã bàn cho khách</p>
        <p className="text-[12.5px] text-[var(--text-secondary)]">Đọc cho khách khi mở bàn, khách nhập khi gọi món qua QR</p>
      </div>
      <span className="font-mono text-[24px] font-extrabold tracking-[0.18em] tabular-nums" aria-label={`Mã bàn ${code.split('').join(' ')}`}>{code}</span>
    </div>
  );
}
