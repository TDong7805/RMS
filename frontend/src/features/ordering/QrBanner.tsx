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
 * Thêm 08/12/2026 (mẫu docs/ke-hoach/mau-noi-bo/qr-dau-trang/chu-nghe-thuat.html):
 *  - chữ xếp tầng lệch: "Mỗi món ăn / là một" viết tay (Dancing Script) + "CÂU CHUYỆN" chữ in đậm có nét gạch vẽ tay;
 *  - hơi nóng bốc lên từ đĩa (đèn bật), Zzz bay lên (đèn tắt);
 *  - muôi / chảo / dao chặt treo dưới mái hiên, lắc theo đèn mỗi lần bấm; cối tiêu, thớt, chậu hương thảo trên quầy.
 * Các chi tiết bên phải neo theo mép phải (đầu bếp cũng neo phải) nên điện thoại rộng hơn vẫn đúng chỗ.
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

/** Hai nét gạch vẽ tay dưới chữ "CÂU CHUYỆN". */
function Swoosh() {
  return (
    <svg aria-hidden viewBox="0 0 168 12" fill="none" stroke={SKY} strokeWidth="2.6" strokeLinecap="round" className="absolute -bottom-[9px] -left-0.5 h-3 w-[168px]">
      <path d="M3 8c30-5 70-7 110-4 18 1.5 34 2 52-1" />
      <path d="M40 10.5c25-2 50-2.5 80-1" strokeWidth="1.6" opacity=".7" />
    </svg>
  );
}

const SCRIPT = { fontFamily: "'Dancing Script', cursive" } as const;
const LINE = { fill: 'none', stroke: CREAM, strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const SWING = { rotate: [0, 9, -7, 5, -3, 1.5, 0] };

/** Muôi, chảo nhỏ, dao chặt treo dưới mái hiên; lắc theo nhịp đèn mỗi lần bật / tắt (lệch nhau một chút). */
function Hanging({ swingKey, reduce }: { swingKey: boolean; reduce: boolean }) {
  const tools = [
    { right: 40, w: 14, h: 54, d: <><path d="M7 0v4" /><circle cx="7" cy="6.5" r="2.5" /><path d="M7 9v28" /><path d="M1 38a6 6 0 0 0 12 0z" fill={INK} /></> },
    { right: 19, w: 18, h: 46, d: <><path d="M9 0v4" /><circle cx="9" cy="6.5" r="2.5" /><path d="M9 9v16" /><circle cx="9" cy="34" r="8.5" fill={INK} /><circle cx="9" cy="34" r="5" opacity=".5" /></> },
    { right: 6, w: 14, h: 50, d: <><path d="M7 0v4" /><circle cx="7" cy="6.5" r="2.5" /><path d="M7 9v12" /><path d="M2 21h10v24a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" fill={INK} /><circle cx="7" cy="26" r="1.4" /></> },
  ];
  return (
    <>
      {tools.map((t, i) => (
        <motion.svg
          key={`${i}-${swingKey}`}
          aria-hidden
          width={t.w}
          height={t.h}
          viewBox={`0 0 ${t.w} ${t.h}`}
          {...LINE}
          className="pointer-events-none absolute top-6 z-[16] overflow-visible"
          style={{ right: t.right, originX: 0.5, originY: 0 }}
          initial={false}
          animate={reduce ? undefined : SWING}
          transition={{ duration: 1.6, delay: i * 0.08, ease: [0.22, 1, 0.36, 1] }}
        >
          {t.d}
        </motion.svg>
      ))}
    </>
  );
}

/** Cối tiêu, thớt gỗ, chậu hương thảo đặt trên quầy, dưới đĩa của đầu bếp. */
function Counter() {
  return (
    <svg aria-hidden width="84" height="34" viewBox="0 0 84 34" {...LINE} className="pointer-events-none absolute bottom-[17px] right-[82px] z-[5] opacity-90">
      <path d="M6 34V20c0-3 2-4 2-7V9h6v4c0 3 2 4 2 7v14z" fill={INK} />
      <path d="M11 9V5M8.5 5h5" />
      <path d="M6 25h10" opacity=".55" />
      <rect x="20" y="27" width="40" height="7" rx="2.5" fill={INK} />
      <circle cx="55" cy="30.5" r="1.3" />
      <path d="M25 30.5h20" opacity=".45" />
      <path d="M64 34l-1.5-10h15L76 34z" fill={INK} />
      <path d="M70 24c-1-6-4-9-7-11M70 24c0-6 1-11 2-15M70 24c2-5 5-7 8-8" />
      <path d="M65 15l-2 1M66.5 17.5l-2.5.5M71.5 12l-2-.5M72 16l-2-.5M76 17l.5-2M74 19.5l1.5-1.5" />
    </svg>
  );
}

/** Ba sợi hơi nóng bốc lên từ đĩa bít tết (chỉ khi đèn bật). */
function Steam({ reduce }: { reduce: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 44 42" fill="none" stroke="#fff6ec" strokeWidth="2" strokeLinecap="round" className="pointer-events-none absolute right-[76px] top-[84px] z-[16] h-[42px] w-11">
      {[10, 22, 34].map((x, i) => (
        <motion.path
          key={x}
          d={`M${x} 40c-5-6 5-10 0-17s4-11 1-18`}
          initial={reduce ? { opacity: 0.6 } : { opacity: 0, y: 8 }}
          animate={reduce ? undefined : { opacity: [0, 0.75, 0], y: [8, 0, -12] }}
          transition={{ duration: 2.6, delay: i * 0.85, repeat: Infinity, ease: 'easeInOut', times: [0, 0.3, 1] }}
        />
      ))}
    </svg>
  );
}

/** Chữ z bay lên cạnh đầu bếp ngủ gật (chỉ khi đèn tắt). */
function Zzz({ reduce }: { reduce: boolean }) {
  const zs = [
    { left: 0, top: 30, size: 11, ch: 'z' },
    { left: 7, top: 16, size: 14, ch: 'z' },
    { left: 15, top: 0, size: 18, ch: 'Z' },
  ];
  return (
    <div aria-hidden className="qr-display pointer-events-none absolute right-[10px] top-[84px] z-[17] h-12 w-7 text-[#cfe0f2]">
      {zs.map((z, i) => (
        <motion.span
          key={i}
          className="absolute leading-none"
          style={{ left: z.left, top: z.top, fontSize: z.size }}
          initial={reduce ? { opacity: 0.8 } : { opacity: 0, x: -4, y: 8 }}
          animate={reduce ? undefined : { opacity: [0, 0.95, 0], x: [-4, 0, 6], y: [8, 0, -10] }}
          transition={{ duration: 3, delay: i, repeat: Infinity, ease: 'easeOut', times: [0, 0.25, 1] }}
        >
          {z.ch}
        </motion.span>
      ))}
    </div>
  );
}

export function QrBanner({ lampOn, onLamp }: { lampOn: boolean; onLamp: (origin: { x: number; y: number }) => void }) {
  const reduce = useReducedMotionConfig();
  const fade = { duration: reduce ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] as const };
  return (
    <section aria-label="Lời chào" className="relative isolate mx-4 mb-3 h-[184px] overflow-hidden rounded-[18px] text-[#fff6ec]" style={{ background: INK, ...LAMP_VARS }}>
      <Doodles />
      {/* Viền đứt bên trong (dưới mái hiên, trên quầy). */}
      <div aria-hidden className="absolute inset-x-2 bottom-[26px] top-[38px] rounded-[10px] border-[1.5px] border-dashed border-[rgba(255,246,236,0.26)]" />
      {/* Quầy kẻ ô cờ dưới chân đầu bếp. */}
      <div
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-[18px] border-t border-[rgba(255,246,236,0.32)]"
        style={{ background: 'repeating-conic-gradient(rgba(255,246,236,0.18) 0 25%, transparent 0 50%) 0 0 / 18px 18px' }}
      />

      <Counter />
      <Hanging swingKey={lampOn} reduce={Boolean(reduce)} />
      {lampOn && <Steam reduce={Boolean(reduce)} />}
      {!lampOn && <Zzz reduce={Boolean(reduce)} />}

      <h2 aria-label="Mỗi món ăn là một câu chuyện" className="absolute left-[18px] top-[36px] z-[17] w-[196px] font-normal">
        <span aria-hidden className="block origin-left -rotate-6 pl-0.5 text-[25px] font-bold leading-none" style={SCRIPT}>Mỗi món ăn</span>
        <span aria-hidden className="ml-[74px] block -rotate-6 text-[17px] font-bold leading-none text-[#a9c3de]" style={SCRIPT}>là một</span>
        <span aria-hidden className="qr-display relative mt-[3px] block origin-left -rotate-3 whitespace-nowrap text-[39px] uppercase" style={{ lineHeight: 0.95, letterSpacing: 0.3 }}>
          Câu chuyện
          <Swoosh />
        </span>
      </h2>
      <p className="absolute left-[40px] top-[128px] z-[17] text-[12px] leading-[1.35] tracking-[0.2px] text-[rgba(255,246,236,0.88)]">
        Lật thực đơn,
        <br />
        chọn chuyện bàn mình
      </p>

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
