import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BT_IMG, STAGES } from './stages';
import { DishTicker } from './DishTicker';

type Steam = { color: string; strength: number } | null;

/**
 * Ba món trên bàn xoay, theo thứ tự quay ra phía trước. k = phóng thêm cho đĩa trong ảnh trông to bằng nhau.
 * steam = hơi nóng trên món khi món ở phía trước (null = món nguội, không có hơi).
 */
const DISHES: readonly { img: string; k: number; name: string; line: string; steam: Steam }[] = [
  {
    img: BT_IMG.dia,
    k: 1,
    name: 'Thăn ngoại bò Úc',
    line: 'Nướng than tới chín hồng, thái lát, ăn kèm sốt tiêu, tỏi nướng và khoai bi.',
    steam: { color: 'rgba(235, 225, 215, 0.6)', strength: 0.6 },
  },
  {
    img: BT_IMG.diaPho,
    k: 1.5,
    name: 'Phở bò Úc tái nạm',
    line: 'Nước dùng ninh xương bò, thịt tái chín tới ngay trong tô.',
    steam: { color: 'rgba(255, 255, 255, 0.85)', strength: 1 },
  },
  {
    img: BT_IMG.diaGoi,
    k: 1.6,
    name: 'Gỏi bò tái chanh',
    line: 'Bò tái chanh trộn rau thơm, hành phi và đậu phộng rang.',
    steam: null,
  },
];
/** Góc đặt từng món trên bàn (90° = phía trước, sát mép dưới tầm nhìn); hai món kia cách 120°. */
const PLACE = [90, -30, 210];
const STEP = 120;
/** Độ trễ khi bàn hạ xuống theo lúc chặng trồi lên (làm mượt nấc con lăn). */
const LAG = 0.12;
/**
 * Không tua theo tay lướt mà "chạm mốc là tự chạy hết", nên dừng tay ở đâu cũng không thấy cảnh dở dang:
 * - Mở đầu (đèn bật, đặt đĩa, hiện chữ) tự chạy trọn 1,2 giây khi chặng gần phủ kín màn hình (mép trên lên quá 15% màn
 *   hình); lướt ngược xuống dưới 30% thì tự tắt trọn trong 0,6 giây.
 * - Quãng lướt chia 3 vùng, mỗi vùng một món; sang vùng nào bàn tự quay hẳn tới món đó (0,55 giây mỗi món, tối đa 0,9 giây).
 */
const INTRO_ON = 0.15;
const INTRO_OFF = 0.3;
const INTRO_IN = 1.2;
const INTRO_OUT = 0.6;
const ZONES = [0.36, 0.68];
const ZONE_GAP = 0.015;
const TURN_PER_DISH = 0.55;
const TURN_MAX = 0.9;
/** Tên món chỉ đổi khi bàn đã gần tới món mới và quay chậm lại (lướt vèo qua thì không nhấp nháy). */
const NAME_NEAR = 25;
const NAME_SLOW = 180;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);
/** Đặt xuống có nảy nhẹ: vượt quá 1 một chút rồi về 1. */
const land = (t: number) => {
  const u = clamp(t);
  return 1 - Math.pow(1 - u, 3) * Math.cos(u * Math.PI * 1.6);
};

/** Vùng lướt (0–1, khi chặng đã dính) → món; có khoảng đệm nhỏ ở ranh giới để dừng tay ngay mép vùng không bị lật qua lại. */
function zoneDish(p: number, current: number): number {
  let d = 0;
  for (const z of ZONES) if (p >= z) d++;
  if (d === current) return d;
  const edge = ZONES[Math.min(d, current)];
  return Math.abs(p - edge) < ZONE_GAP ? current : d;
}

/** Đèn chớp lúc bật (tính theo thời gian, không theo lướt): sáng · tắt · sáng · lờ mờ · sáng. */
const FLICKER: [number, number][] = [[0, 0.2], [70, 1], [140, 0.25], [230, 1], [330, 0.55], [420, 1]];
function flicker(msSinceOn: number): number {
  if (msSinceOn > 520) return 1;
  for (let i = FLICKER.length - 1; i >= 0; i--) if (msSinceOn >= FLICKER[i][0]) return FLICKER[i][1];
  return 1;
}

/** Tên món mới trượt vào từ phía ngược chiều quay. */
function slideIn(box: HTMLElement, dir: number) {
  box.getAnimations().forEach((a) => a.cancel());
  box.animate([{ transform: `translateX(${dir * 48}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], {
    duration: 300,
    easing: 'cubic-bezier(.2,.8,.2,1)',
  });
}

/**
 * Chặng 3 · Ra đĩa: mặt bàn gỗ tròn nhìn từ trên xuống ở nửa trên, mỗi lúc chỉ thấy một món ở phía trước. Chặng dính 250svh:
 * - Lúc chặng trồi lên: phòng tối (dải chuyển màu trước đó đã tắt dần lửa), bàn lờ mờ hạ xuống.
 * - Khi chặng gần phủ kín màn hình: tự chạy trọn phần mở đầu (đèn treo bật, chớp 2 cái rồi sáng hẳn; đĩa được đặt xuống,
 *   bóng thu lại sát chân đĩa, nảy nhẹ; chữ hiện sau cùng). Món phía trước có hơi nóng (phở rõ, thăn bò nhẹ, gỏi không có).
 * - Lướt tiếp: quãng lướt chia 3 vùng, sang vùng nào bàn tự quay hẳn tới món đó; tên món trượt theo chiều quay.
 * Dừng tay ở đâu cũng luôn thấy trọn một món (không có cảnh đèn nửa tối, đĩa nửa hiện, hay nửa món này nửa món kia).
 * Kéo ngang trên bàn cũng xoay được; con lăn và vuốt dọc luôn cuộn trang. Lướt ngược lên thì mọi thứ chạy ngược lại.
 * Luôn chuyển động (quy tắc K3 của website), kể cả khi máy bật giảm chuyển động.
 */
export function StagePlate() {
  const ref = useRef<HTMLElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const darkRef = useRef<HTMLDivElement>(null);
  const steamRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const dishRefs = useRef<(HTMLImageElement | null)[]>([]);
  const shadowRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const drag = useRef<{ from: number; base: number } | null>(null);
  const manual = useRef({ now: 0, target: 0 });
  /** Chiều trượt chữ của lần đổi món gần nhất: 1 = bàn quay theo chiều kim đồng hồ. */
  const slideDir = useRef(0);
  const [shown, setShown] = useState(0);
  const shownRef = useRef(0);
  shownRef.current = shown;
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const sec = ref.current;
    if (!sec) return;
    let raf = 0;
    let visible = false;
    let front = 0;
    let lampOnAt: number | null = null;
    // Giá trị đã làm mượt; lần vẽ đầu lấy luôn giá trị thật (mở trang ngay giữa chặng thì không chạy lại từ đầu).
    let first = true;
    let lastNow = 0;
    let turn = 0;
    let dishTarget = 0;
    let tween: { from: number; to: number; start: number; dur: number } | null = null;
    let introOn = false;
    let intro = 0;
    let rise = 0;
    let swap = 0;
    // Mỗi khung hình chỉ đổi transform / opacity (máy vẽ lại rất nhẹ) và chỉ ghi khi giá trị thật sự đổi,
    // nên lúc đứng yên không tốn gì.
    const written = new WeakMap<HTMLElement, Record<string, string>>();
    const put = (el: HTMLElement | null | undefined, prop: 'transform' | 'opacity', value: string) => {
      if (!el) return;
      let rec = written.get(el);
      if (!rec) written.set(el, (rec = {}));
      if (rec[prop] === value) return;
      rec[prop] = value;
      el.style[prop] = value;
    };
    const f2 = (n: number) => n.toFixed(2);

    /** Đổi tên món: chữ cũ trượt ra theo chiều quay rồi mới đổi sang món mới (món mới trượt vào ở useLayoutEffect). */
    const changeDish = (idx: number, dir: number) => {
      const token = ++swap;
      const box = textRef.current;
      if (!box) return setShown(idx);
      box.getAnimations().forEach((a) => a.cancel());
      const out = box.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 36}px)`, opacity: 0 }], {
        duration: 150,
        easing: 'cubic-bezier(.4,0,1,1)',
        fill: 'forwards',
      });
      out.onfinish = () => {
        if (token !== swap) return;
        slideDir.current = dir;
        // Quay đi rồi quay lại đúng món đang hiện trước khi chữ trượt ra xong: setShown không làm render lại nên
        // useLayoutEffect không chạy, chữ sẽ kẹt ở trạng thái ẩn (fill: forwards) → tự cho chữ trượt vào.
        if (shownRef.current === idx) slideIn(box, dir);
        else setShown(idx);
      };
    };

    const frame = (now: number) => {
      raf = 0;
      const r = sec.getBoundingClientRect();
      const vh = window.innerHeight;
      const R = (tableRef.current?.offsetWidth ?? 0) / 2;
      // enter: mép trên chặng đi từ đáy màn hình lên đỉnh (chặng đang trồi lên). p: tiến độ khi chặng đã dính.
      const enterRaw = clamp((vh - r.top) / vh);
      const pRaw = clamp(-r.top / Math.max(1, r.height - vh));
      // Mốc mở đầu (có khoảng đệm để dừng tay ngay mốc không bật tắt liên tục).
      if (r.top < vh * INTRO_ON) introOn = true;
      else if (r.top > vh * INTRO_OFF) introOn = false;
      const nextDish = zoneDish(pRaw, dishTarget);

      const dt = first ? 0 : Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      const prevTurn = turn;
      if (first) {
        // Mở trang ngay giữa chặng (vd. /#chang-dia): hiện luôn trạng thái đứng yên, không chạy lại từ đầu.
        dishTarget = nextDish;
        turn = dishTarget * STEP;
        intro = introOn ? 1 : 0;
        rise = enterRaw;
        first = false;
      } else {
        if (nextDish !== dishTarget) {
          dishTarget = nextDish;
          const to = dishTarget * STEP;
          tween = { from: turn, to, start: now, dur: Math.min(TURN_MAX, (Math.abs(to - turn) / STEP) * TURN_PER_DISH) * 1000 };
        }
        if (tween) {
          const u = clamp((now - tween.start) / Math.max(1, tween.dur));
          turn = tween.from + (tween.to - tween.from) * ease(u);
          if (u >= 1) tween = null;
        }
        intro = clamp(intro + (introOn ? dt / INTRO_IN : -dt / INTRO_OUT));
        rise += (enterRaw - rise) * (1 - Math.exp(-dt / LAG));
      }
      const speed = dt > 0 ? Math.abs(turn - prevTurn) / dt : 0;
      // Phần mở đầu dùng lại nhịp cũ (0–0,25): đèn 0–0,09, đặt đĩa 0,07–0,23, chữ 0,18–0,25.
      const p = intro * 0.25;
      const enter = rise;

      const m = manual.current;
      m.now += (m.target - m.now) * 0.14;
      const angle = turn + m.now;

      // Bàn hạ nhẹ, xoay nhẹ khi chặng trồi lên.
      const tIn = ease(enter);
      put(tableRef.current, 'transform', `translate(-50%, ${f2(-50 + (1 - tIn) * -22)}%)`);
      const th = angle + (1 - tIn) * -24;
      put(spinRef.current, 'transform', `rotate(${f2(th)}deg)`);

      // Đèn: độ sáng theo lướt × chớp lúc vừa bật. Lướt ngược lên quá ngưỡng thì lần sau chớp lại.
      const level = ease(clamp(p / 0.09));
      if (level > 0.5 && lampOnAt === null) lampOnAt = now;
      if (level < 0.2) lampOnAt = null;
      const L = level * (lampOnAt === null ? 1 : flicker(now - lampOnAt));
      // Phòng tối mờ dần, quầng đèn to dần và sáng dần.
      put(darkRef.current, 'opacity', f2(1 - L));
      put(glowRef.current, 'opacity', f2(L * 0.9));
      put(glowRef.current, 'transform', `translate(-50%, -50%) scale(${f2(0.45 + 0.55 * L)})`);

      // Đặt đĩa: món 3, món 2, rồi món 1 (phía trước) sau cùng. Bóng tính theo màn hình (đèn trên bên trái) rồi quay
      // ngược về khung của đĩa, nên luôn đổ xuống dưới bên phải dù bàn xoay.
      [2, 1, 0].forEach((di, order) => {
        const t = clamp((p - 0.07 - order * 0.04) / 0.08);
        const lt = land(t);
        const lift = 1 - clamp(lt);
        const o = clamp(t / 0.3);
        put(dishRefs.current[di], 'transform', `scale(${f2((1.2 - 0.2 * lt) * DISHES[di].k)})`);
        put(dishRefs.current[di], 'opacity', f2(o));
        // Bóng là một vòng tròn mờ riêng (không lọc bóng trên ảnh lớn): xa, to, nhạt khi đĩa còn nhấc lên.
        const sx = R * (0.012 + 0.1 * lift);
        const sy = R * (0.02 + 0.13 * lift);
        const rot = ((th + PLACE[di] - 90) * Math.PI) / 180;
        const lx = sx * Math.cos(rot) + sy * Math.sin(rot);
        const ly = -sx * Math.sin(rot) + sy * Math.cos(rot);
        put(shadowRefs.current[di], 'transform', `translate(${f2(lx)}px, ${f2(ly)}px) scale(${f2(1 + 0.18 * lift)})`);
        put(shadowRefs.current[di], 'opacity', f2(o * (0.8 - 0.4 * lift)));
      });
      const tt = ease(clamp((p - 0.18) / 0.07));
      put(titleRef.current, 'opacity', f2(tt));
      put(titleRef.current, 'transform', `translateY(${f2((1 - tt) * 24)}px)`);
      put(infoRef.current, 'opacity', f2(tt));

      // Món phía trước, hơi nóng khi bàn đứng gần đúng chỗ.
      const nearest = Math.round(angle / STEP);
      const off = Math.abs(angle - nearest * STEP);
      const idx = ((nearest % 3) + 3) % 3;
      if (idx !== front && off < NAME_NEAR && speed < NAME_SLOW) {
        changeDish(idx, idx === (front + 1) % 3 ? 1 : -1);
        front = idx;
        const st = DISHES[idx].steam;
        if (st && steamRef.current) {
          steamRef.current.style.setProperty('--steam-c', st.color);
          steamRef.current.style.setProperty('--steam-o', String(st.strength));
        }
      }
      steamRef.current?.toggleAttribute('data-on', !!DISHES[idx].steam && idx === front && intro >= 1 && off < 12);

      // Chạy liên tục khi chặng ở gần màn hình (đèn chớp theo thời gian); ngoài ra chạy nốt khi bàn còn đuổi theo.
      const settling =
        Math.abs(m.target - m.now) > 0.05 || tween !== null || intro !== (introOn ? 1 : 0) || Math.abs(enterRaw - rise) > 0.0005;
      if (visible || settling) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) kick();
      },
      { rootMargin: '50% 0px' },
    );
    io.observe(sec);
    window.addEventListener('resize', kick);
    // Hơi nóng của món đầu.
    const st = DISHES[0].steam;
    if (st && steamRef.current) {
      steamRef.current.style.setProperty('--steam-c', st.color);
      steamRef.current.style.setProperty('--steam-o', String(st.strength));
    }
    kick();
    return () => {
      io.disconnect();
      window.removeEventListener('resize', kick);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Tên món mới trượt vào từ phía ngược chiều quay.
  useLayoutEffect(() => {
    const box = textRef.current;
    const dir = slideDir.current;
    if (!box || !dir) return;
    slideIn(box, dir);
  }, [shown]);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { from: e.clientX, base: manual.current.target };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const v = drag.current.base + (e.clientX - drag.current.from) * 0.35;
    manual.current.target = manual.current.now = v;
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    // Thả tay: trượt về món gần nhất (phần kéo luôn là bội số 120° nên ở quãng dừng món đứng đúng phía trước).
    manual.current.target = Math.round(manual.current.target / STEP) * STEP;
  };

  const dish = DISHES[shown];

  return (
    <section ref={ref} id={STAGES[2].anchor} data-stage="dia" className="bt-stage bt-plate" aria-labelledby="bt-plate-title">
      <div className="bt-sticky">
        <div
          ref={tableRef}
          className="bt-turntable"
          data-dragging={dragging || undefined}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          aria-hidden
        >
          <div ref={spinRef} className="bt-turntable-spin">
            <div className="bt-turntable-wood">
              <img src={BT_IMG.banGo} alt="" loading="lazy" draggable={false} />
            </div>
            {DISHES.map((d, i) => (
              <div
                key={d.img}
                className="bt-turntable-dish"
                style={{ '--a': `${PLACE[i]}deg` } as CSSProperties}
              >
                <span
                  ref={(el) => {
                    shadowRefs.current[i] = el;
                  }}
                  className="bt-turntable-shadow"
                />
                <img
                  ref={(el) => {
                    dishRefs.current[i] = el;
                  }}
                  src={d.img}
                  alt=""
                  loading="lazy"
                  draggable={false}
                />
              </div>
            ))}
          </div>
          <div className="bt-turntable-rim" />
        </div>
        <div ref={glowRef} className="bt-lamp-glow" aria-hidden />
        <div ref={steamRef} className="bt-steam" aria-hidden>
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="bt-lamp-vignette" aria-hidden />
        <div ref={darkRef} className="bt-lamp-dark" aria-hidden />

        <div className="bt-plate-copy mx-auto max-w-[1440px] pl-5 pr-11 md:pl-14 md:pr-36">
          <h2 ref={titleRef} id="bt-plate-title" className="bt-display bt-plate-title text-[clamp(56px,8.5vw,140px)] text-[var(--bt-on-coal)]">
            Ra
            <br />
            đĩa
          </h2>
          <div ref={infoRef} className="bt-plate-info">
            <div ref={textRef} className="bt-plate-text">
              <p className="bt-display text-[clamp(26px,2.4vw,34px)] text-[var(--bt-on-coal)]" aria-live="polite">
                <span className="sr-only">Món đang xem: </span>
                {dish.name}
              </p>
              <p className="bt-copy bt-plate-line mt-2 text-[var(--bt-on-coal-muted)]">{dish.line}</p>
            </div>
            <Link to="/thuc-don" className="bt-btn bt-btn-line mt-5 text-[var(--bt-on-coal)]">
              Xem thực đơn <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </div>
        <DishTicker />
      </div>
    </section>
  );
}
