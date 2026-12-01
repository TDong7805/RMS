import { useEffect, useState, type MouseEvent } from 'react';
import { cn } from '@/lib/cn';
import { STAGES } from './stages';
import { useActiveStage } from './useStageProgress';

/**
 * Thanh tiến trình bên phải: các mốc Sống · Lửa · Đĩa · Quán · Bàn, chấm cam ở chặng đang xem; bấm mốc thì cuộn tới chặng.
 * Màu chữ đổi theo nền của chặng (data-on). Ẩn khi không chặng nào trên màn hình (đang ở chân trang).
 */
export function ProgressRail() {
  const active = useActiveStage();
  // Chỉ hiện mốc có chặng trên trang (vd. Giới thiệu bị ẩn khi Cấu hình chưa có nội dung).
  const [stages, setStages] = useState(STAGES);
  useEffect(() => setStages(STAGES.filter((s) => document.getElementById(s.anchor))), []);
  const index = stages.findIndex((s) => s.id === active);

  const go = (anchor: string) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="bt-rail" aria-label="Các chặng của miếng bò" data-on={active ?? 'none'} data-hidden={active === null}>
      <span className="bt-rail-line" aria-hidden />
      <ol>
        {stages.map((s, i) => (
          <li key={s.id}>
            <a href={`#${s.anchor}`} onClick={go(s.anchor)} aria-current={i === index ? 'step' : undefined} className={cn(i <= index && 'is-past')}>
              <span className="bt-rail-dot" aria-hidden />
              <span className="bt-rail-label">{s.label}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
