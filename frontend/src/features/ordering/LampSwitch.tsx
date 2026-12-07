import { useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotionConfig, useTransform, type PanInfo } from 'motion/react';
import { cn } from '@/lib/cn';

/**
 * Nút sáng / tối dạng đèn chụp hình nón (cùng kiểu đèn của màn hình chờ), treo cạnh khối ghi chú đầu trang, có sợi dây kéo.
 * Kéo núm dây xuống rồi thả (hoặc bấm núm / bấm đèn / phím Enter) để bật – tắt: đèn sáng = nền sáng, tắt = nền tối.
 * Thả tay thì dây nảy lên, đèn đung đưa vài nhịp (chùm sáng xoay cùng đèn). onToggle nhận vị trí núm để màn hình đổi màu lan ra từ đó.
 */
export function LampSwitch({ on, onToggle, className, beam }: {
  on: boolean;
  onToggle: (origin: { x: number; y: number }) => void;
  className?: string;
  /** Cỡ chùm sáng lớn (băng chào). Không truyền: vệt sáng nhỏ như cũ. */
  beam?: { width: number; height: number };
}) {
  const reduce = useReducedMotionConfig();
  const pull = useMotionValue(0);
  const cordLen = useTransform(pull, (v) => 16 + Math.max(0, v));
  const swing = useMotionValue(0);
  const knob = useRef<HTMLButtonElement>(null);

  const fire = () => {
    const r = knob.current?.getBoundingClientRect();
    onToggle(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth - 40, y: 80 });
    if (!reduce) animate(swing, [0, 9, -7, 5, -3, 1.5, 0], { duration: 1.6, ease: 'easeOut' });
  };
  const onDragEnd = (_: unknown, i: PanInfo) => {
    if (i.offset.y > 16) fire();
    animate(pull, 0, { type: 'spring', stiffness: 520, damping: reduce ? 40 : 9 });
  };

  return (
    <motion.div className={cn('pointer-events-none absolute right-5 top-0 z-10 flex w-14 flex-col items-center', className)} style={{ rotate: swing, transformOrigin: '50% 0%' }}>
      {/* Dây treo */}
      <span aria-hidden className="h-2 w-[2px] bg-[var(--qr-muted)]" />
      {/* Chụp đèn hình nón (vùng bấm 44px) */}
      <button type="button" onClick={fire} aria-label={on ? 'Tắt đèn – chuyển sang nền tối' : 'Bật đèn – chuyển sang nền sáng'} className="pointer-events-auto relative grid h-11 w-11 place-items-start justify-center">
        <svg width="40" height="26" viewBox="0 0 40 26" aria-hidden>
          <rect x="17" y="0" width="6" height="5" rx="1" fill="var(--qr-text)" />
          <path d="M16.5 4.5 L23.5 4.5 L38 23 L2 23 Z" fill="var(--qr-text)" />
          <path d="M16.5 4.5 L19 4.5 L7 23 L2 23 Z" fill="var(--qr-on-solid)" opacity="0.14" />
          <rect x="1.5" y="22.5" width="37" height="2.5" rx="1.2" fill={on ? '#ffd9a0' : 'var(--qr-muted)'} />
        </svg>
        {/* Chùm sáng rọi xuống khi đèn bật: nằm TRONG khối xoay nên đung đưa cùng đèn (một chùm duy nhất). */}
        <span
          aria-hidden
          className={cn('pointer-events-none absolute left-1/2 top-[24px] -translate-x-1/2 transition-opacity duration-500', on ? 'opacity-100' : 'opacity-0')}
          style={{
            width: beam?.width ?? 76,
            height: beam?.height ?? 44,
            background: `linear-gradient(rgba(255,216,156,${beam ? 0.42 : 0.32}), transparent ${beam ? '92%' : '100%'})`,
            clipPath: beam ? 'polygon(43% 0, 57% 0, 100% 100%, 0 100%)' : 'polygon(25% 0, 75% 0, 100% 100%, 0 100%)',
            mixBlendMode: beam ? 'screen' : undefined,
          }}
        />
      </button>
      {/* Dây kéo + núm */}
      <motion.span aria-hidden className="w-px bg-[var(--qr-muted)]" style={{ height: cordLen }} />
      <motion.button
        ref={knob}
        type="button"
        tabIndex={-1}
        aria-hidden
        // Kéo bằng cử chỉ "pan": dây dài ra theo tay (tối đa ~40px), núm đi theo đầu dây.
        onPan={(_, i) => pull.set(Math.max(0, Math.min(40, i.offset.y * 0.8)))}
        onPanEnd={onDragEnd}
        onClick={fire}
        whileTap={{ scale: 1.15 }}
        // Vùng chạm 44px (núm nhìn thấy chỉ 10×14px ở giữa) để kéo dây dễ.
        className="pointer-events-auto relative z-10 -mt-[15px] grid h-11 w-11 touch-none place-items-center"
      >
        <span aria-hidden className="h-[14px] w-[10px] rounded-full bg-[var(--qr-fire)]" />
      </motion.button>
    </motion.div>
  );
}
