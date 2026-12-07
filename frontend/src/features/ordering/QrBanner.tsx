import type { CSSProperties } from 'react';
import { AnimatePresence, motion, useReducedMotionConfig } from 'motion/react';
import { LampSwitch } from '@/features/ordering/LampSwitch';

/**
 * Băng chào đầu trang QR (chốt 08/12/2026, bản "B+D"): nền xanh mực có nét vẽ dao / nĩa / bít tết rải mờ, viền đứt,
 * mái hiên sọc kem – xanh trời mép vỏ sò, quầy kẻ ô cờ; chữ bên trái, đầu bếp len dạ bên phải.
 * Đèn treo dưới mái hiên là công tắc sáng / tối của trang:
 *  - đèn bật (nền sáng): đầu bếp mở mắt cười đưa đĩa bít tết, chùm sáng rọi xuống (chùm sáng đung đưa cùng đèn);
 *  - đèn tắt (nền tối): đầu bếp ngủ gật, băng tối lại.
 * Hai ảnh cùng khổ 600×800, cùng chỗ đứng → chuyển mờ dần trông như đầu bếp gật đầu tỉnh dậy.
 */

const INK = '#1d3046';
const CREAM = '#f3e9da';
const SKY = '#6f93b8';

/** Đèn luôn màu than; núm kéo màu ánh đèn để thấy rõ trên nền mực ở cả hai chế độ. */
const LAMP_VARS = {
  '--qr-text': '#141110',
  '--qr-muted': 'rgba(243,233,218,0.45)',
  '--qr-on-solid': '#ede6da',
  '--qr-fire': '#ffd9a0',
} as CSSProperties;

/** Mép vỏ sò của mái hiên: 20 sọc, mỗi sọc một cung tròn ở mép dưới. */
const STRIPES = 20;
const SW = 358 / STRIPES;
const SCALLOP = `M0 0H358V18 ${Array.from({ length: STRIPES }, (_, i) => `A${SW / 2} ${SW / 2} 0 0 1 ${(358 - (i + 1) * SW).toFixed(2)} 18`).join(' ')}Z`;

function Awning() {
  return (
    <svg aria-hidden viewBox="0 0 358 30" preserveAspectRatio="none" className="absolute inset-x-0 top-0 z-20 h-[30px] w-full drop-shadow-[0_3px_3px_rgba(0,0,0,0.25)]">
      <defs>
        <clipPath id="qr-awning">
          <path d={SCALLOP} />
        </clipPath>
      </defs>
      <g clipPath="url(#qr-awning)">
        {Array.from({ length: STRIPES }, (_, i) => (
          <rect key={i} x={i * SW} y={0} width={SW + 0.5} height={30} fill={i % 2 ? SKY : CREAM} />
        ))}
      </g>
    </svg>
  );
}

/** Nét vẽ tay rải mờ trên nền: dao, nĩa, bít tết, cành hương thảo, hạt tiêu. */
function Doodles() {
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full opacity-20">
      <defs>
        <pattern id="qr-doodle" width="120" height="96" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <g fill="none" stroke="#fff6ec" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 10v26M10 10v8a4 4 0 0 0 8 0v-8M14 36v14" />
            <path d="M40 10c6 4 6 14 0 18v22" />
            <path d="M66 18c8-6 26-4 30 4 4 9-6 16-18 15-9-1-18-6-12-19z" />
            <path d="M74 24c6-2 12-1 15 3" />
            <path d="M18 72c10-10 24-12 34-8M26 70l-3-6M34 66l-2-7M42 64l1-7M30 68l4 5M38 65l4 4" />
            <circle cx="86" cy="70" r="2" />
            <circle cx="96" cy="76" r="2" />
            <circle cx="90" cy="82" r="2" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#qr-doodle)" />
    </svg>
  );
}

export function QrBanner({ lampOn, onLamp }: { lampOn: boolean; onLamp: (origin: { x: number; y: number }) => void }) {
  const reduce = useReducedMotionConfig();
  const fade = { duration: reduce ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] as const };
  return (
    <section aria-label="Lời chào" className="relative isolate mx-4 mb-3 h-[184px] overflow-hidden rounded-[18px]" style={{ background: INK, ...LAMP_VARS }}>
      <Doodles />
      {/* Viền đứt bên trong (dưới mái hiên, trên quầy). */}
      <div aria-hidden className="absolute inset-x-2 bottom-[26px] top-[38px] rounded-[10px] border-[1.5px] border-dashed border-[rgba(255,246,236,0.26)]" />
      {/* Quầy kẻ ô cờ dưới chân đầu bếp. */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-[18px] border-t border-[rgba(255,246,236,0.32)]"
        style={{ background: 'repeating-conic-gradient(rgba(255,246,236,0.18) 0 25%, transparent 0 50%) 0 0 / 18px 18px' }}
      />

      <div className="relative z-[17] flex h-full w-[52%] flex-col justify-center pb-4 pl-5 pt-6 text-[#fff6ec]">
        <h2 className="qr-display text-[24px] leading-[1.06]">Mỗi món ăn là một câu chuyện</h2>
        <p className="mt-1.5 text-[13px] leading-[1.4] text-[rgba(255,246,236,0.86)]">Lật thực đơn, chọn chuyện bàn mình</p>
      </div>

      <div className="pointer-events-none absolute -bottom-[34px] right-[-6px] z-10 h-[200px] w-[150px]">
        <AnimatePresence initial={false}>
          <motion.img
            key={lampOn ? 'on' : 'off'}
            src={lampOn ? '/images/qr/dau-bep-bat-den.webp' : '/images/qr/dau-bep-tat-den.webp'}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-contain object-bottom"
            style={{ filter: 'drop-shadow(0 14px 18px rgba(0,0,0,0.35))' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={fade}
          />
        </AnimatePresence>
      </div>

      {/* Đèn tắt: phủ tối nền + đầu bếp (chữ, mái hiên và đèn nằm trên lớp này nên vẫn sáng rõ). */}
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-[15] bg-[#0c0705]" initial={false} animate={{ opacity: lampOn ? 0 : 0.4 }} transition={fade} />

      <Awning />
      <LampSwitch on={lampOn} onToggle={onLamp} beam={{ width: 150, height: 165 }} className="right-[96px] top-[22px] z-[16]" />
    </section>
  );
}
