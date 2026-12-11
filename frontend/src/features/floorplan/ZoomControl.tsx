import { Minus, Plus } from 'lucide-react';

/** Nút thu nhỏ / phóng to; bấm số % để về vừa khung. */
export function ZoomControl({ zoom, onChange }: { zoom: number; onChange: (fn: (z: number) => number) => void }) {
  const btn = 'grid h-7 w-7 place-items-center rounded-[var(--radius-icon,8px)] hover:bg-[var(--bg-surface)]';
  return (
    <div className="flex items-center gap-1 rounded-[var(--radius-icon,10px)] bg-[var(--bg-subtle)] p-1">
      <button type="button" aria-label="Thu nhỏ" onClick={() => onChange((z) => +(z - 0.1).toFixed(2))} className={btn}><Minus size={14} /></button>
      <button type="button" onClick={() => onChange(() => 0)} className="w-12 text-center font-mono text-[12px] font-semibold" title="Vừa khung" aria-label={`Đang ${Math.round(zoom * 100)}%, bấm để về vừa khung`}>{Math.round(zoom * 100)}%</button>
      <button type="button" aria-label="Phóng to" onClick={() => onChange((z) => +(z + 0.1).toFixed(2))} className={btn}><Plus size={14} /></button>
    </div>
  );
}
