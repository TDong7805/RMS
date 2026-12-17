import { thumb } from '@/lib/thumb';
import './menu.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Clock, Flame, Phone, SearchX } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatCurrency } from '@/lib/format';
import type { PublicCategory, PublicMenu, PublicMenuItem, PublicSetMenu, PublicSite } from '@/types';
import { GoldDust } from '../home/effects';
import { SearchField } from '../SearchField';
import { DishDetail, type DetailTarget } from './DishDetail';
import { itemMatches, keywordWords, setMatches } from './search';

/** Món cần đưa tới (chatbot website: /thuc-don?mon=… | ?set=…); nonce đổi mỗi lần điều hướng để bấm lại cùng món vẫn chạy. */
export interface MenuFocus {
  kind: 'dish' | 'set';
  id: string;
  nonce: string;
}

const SET_ID = 'set';
const setKey = (id: string) => `set:${id}`;
const rowId = (key: string) => `mon-${key.replace(':', '-')}`;
const chapterId = (id: string) => `chuong-${id}`;

/** 1 → "I", 4 → "IV", 12 → "XII". */
function roman(n: number): string {
  const map: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  let x = n;
  for (const [v, s] of map) {
    while (x >= v) {
      out += s;
      x -= v;
    }
  }
  return out;
}

type Chapter = {
  id: string;
  title: string;
  chapter: number;
  items: PublicMenuItem[];
  /** Món gợi ý của bếp (ảnh mở đầu chương): món bán chạy có ảnh trước, không có thì món đầu tiên có ảnh. */
  pick: PublicMenuItem | null;
  image: string | null;
};

/**
 * Thực đơn website dạng CUỘN DỌC kiểu tạp chí (16/12/2026 — thay sách lật vì khách khó lật trang), nền than, chữ đồng.
 *  - Đầu trang: tên quán chữ nhũ, khẩu hiệu, số chương / số món.
 *  - Thanh dính dưới thanh đầu trang: ô tìm món (lọc ngay trên dữ liệu đã tải, không dấu) + các chương (tô chương đang xem).
 *  - Mỗi chương: ảnh lớn tràn ngang (số chương La Mã, tên danh mục, món gợi ý của bếp) rồi danh sách món hai cột
 *    (ảnh nhỏ, tên — dòng chấm — giá, mô tả). Bấm món / ảnh → thẻ chi tiết (DishDetail).
 *  - Set menu: lưới thẻ có ảnh. Cuối trang: mời đặt bàn.
 *  - ?q=… (ô tìm ở thanh đầu trang) mở sẵn kết quả tìm; ?mon=<id> / ?set=<id> (chatbot) cuộn tới món đó và làm nổi bật.
 */
export function MenuView({ menu, site, focus }: { menu: PublicMenu; site: PublicSite; focus: MenuFocus | null }) {
  const [params, setParams] = useSearchParams();
  const urlQuery = params.get('q') ?? '';
  const [query, setQuery] = useState(urlQuery);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [active, setActive] = useState('');
  const closeDetail = useCallback(() => setDetailKey(null), []);

  // Ô tìm ở thanh đầu trang đổi ?q khi đang ở trang này → cập nhật ô tìm; gõ ở đây → ghi lại ?q (thay, không thêm lịch sử).
  useEffect(() => {
    setQuery((q) => (q.trim() === urlQuery ? q : urlQuery));
  }, [urlQuery]);
  useEffect(() => {
    const t = window.setTimeout(() => {
      const q = query.trim();
      if (q === urlQuery) return;
      const next = new URLSearchParams(params);
      if (q) next.set('q', q);
      else next.delete('q');
      setParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ ghi khi từ khóa đổi
  }, [query]);

  /* ---------------------------------------------------- Chương */
  const chapters: Chapter[] = useMemo(() => {
    const out: Chapter[] = [];
    menu.categories.forEach((cat: PublicCategory) => {
      const items = menu.items.filter((i) => i.categoryId === cat.id);
      if (!items.length) return;
      const withImg = items.filter((i) => i.image && !i.soldOut);
      const pick = withImg.find((i) => menu.featured.includes(i.id)) ?? withImg[0] ?? null;
      out.push({ id: cat.id, title: cat.name, chapter: out.length + 1, items, pick, image: pick?.image ?? cat.image });
    });
    return out;
  }, [menu]);
  const setChapter = chapters.length + 1;
  const setCover = menu.sets.find((s) => s.image)?.image ?? null;
  const nav = useMemo(
    () => [...chapters.map((c) => ({ id: c.id, title: c.title })), ...(menu.sets.length ? [{ id: SET_ID, title: 'Set menu' }] : [])],
    [chapters, menu.sets.length],
  );

  /* ---------------------------------------------------- Tìm kiếm */
  const words = useMemo(() => keywordWords(query), [query]);
  const searching = words.length > 0;
  const results = useMemo(() => {
    if (!searching) return null;
    const groups = chapters
      .map((c) => ({ ...c, items: c.items.filter((i) => itemMatches(i, c.title, words)) }))
      .filter((c) => c.items.length);
    const sets = menu.sets.filter((s) => setMatches(s, words));
    return { groups, sets, count: groups.reduce((n, g) => n + g.items.length, 0) + sets.length };
  }, [searching, chapters, menu.sets, words]);

  /* ---------------------------------------------------- Chương đang xem (tô trên thanh chương) */
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (searching) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive((e.target as HTMLElement).dataset.chapter ?? '');
      },
      { rootMargin: '-35% 0px -60% 0px' },
    );
    document.querySelectorAll<HTMLElement>('[data-chapter]').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [searching, nav]);
  // Giữ chương đang xem trong tầm nhìn của dải chương (cuộn ngang dải, không cuộn trang).
  useEffect(() => {
    const strip = barRef.current?.querySelector<HTMLElement>('.mn-chips');
    const chip = strip?.querySelector<HTMLElement>(`[data-id="${CSS.escape(active)}"]`);
    if (!strip || !chip) return;
    strip.scrollTo({ left: chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
  }, [active]);

  // Bắt đầu tìm khi đang cuộn sâu: nội dung co lại làm trang rơi xuống chân trang → đưa về đầu kết quả, ngay dưới thanh dính.
  useEffect(() => {
    const bar = barRef.current;
    if (!searching || !bar) return;
    const header = parseFloat(getComputedStyle(bar).top) || 0;
    // Vị trí tự nhiên của thanh = đáy phần mở đầu (thanh đang dính nên không đo trực tiếp được).
    const hero = bar.previousElementSibling;
    if (!hero) return;
    const target = hero.getBoundingClientRect().bottom + window.scrollY - header;
    if (window.scrollY > target) window.scrollTo({ top: target, behavior: 'instant' });
  }, [searching]);

  const goChapter = (id: string) => {
    setQuery('');
    // Đợi bỏ lọc tìm kiếm (các chương hiện lại) rồi mới cuộn.
    requestAnimationFrame(() => document.getElementById(chapterId(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  /* ---------------------------------------------------- Chatbot gửi món tới: cuộn tới + làm nổi bật (mỗi lần điều hướng một lần) */
  const focusDone = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || focusDone.current === focus.nonce) return;
    focusDone.current = focus.nonce;
    const key = focus.kind === 'set' ? setKey(focus.id) : focus.id;
    setQuery('');
    window.setTimeout(() => {
      document.getElementById(rowId(key))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(key);
    }, 120);
  }, [focus]);
  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight(null), 2800);
    return () => window.clearTimeout(t);
  }, [highlight]);

  /* ---------------------------------------------------- Thẻ chi tiết */
  const detail: DetailTarget | null = useMemo(() => {
    if (!detailKey) return null;
    if (detailKey.startsWith('set:')) {
      const set = menu.sets.find((x) => setKey(x.id) === detailKey);
      return set ? { kind: 'set', set } : null;
    }
    const item = menu.items.find((x) => x.id === detailKey);
    if (!item) return null;
    return { kind: 'dish', item, category: menu.categories.find((c) => c.id === item.categoryId)?.name ?? 'Thực đơn' };
  }, [detailKey, menu]);

  const rowProps = { onOpen: setDetailKey, highlight };

  return (
    <div className="mn-page">
      <header className="mn-hero">
        <GoldDust density={6} />
        <div className="mn-hero__inner">
          <p className="mn-hero__kicker">Thực đơn</p>
          <h1 className="mn-hero__name site-display"><span className="mn-foil">{site.brand.name}</span></h1>
          {site.brand.slogan ? <p className="mn-hero__slogan">{site.brand.slogan}</p> : null}
          <span className="mn-orn" aria-hidden><i /></span>
          <p className="mn-hero__meta">
            {nav.length} chương · {menu.totalItems} món{menu.sets.length ? ` · ${menu.sets.length} set menu` : ''}
          </p>
        </div>
      </header>

      <div ref={barRef} className="mn-bar">
        <div className="mn-bar__inner">
          <SearchField
            id="menu-search"
            label="Tìm món"
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            placeholder="Tìm món: bít tết, phở, lẩu…"
            maxLength={60}
            compact
            className="mn-bar__search"
          />
          <nav className="mn-chips" aria-label="Các chương thực đơn">
            {nav.map((c, i) => (
              <button key={c.id} type="button" data-id={c.id} className={cn('mn-chip', !searching && active === c.id && 'mn-chip--on')}
                aria-current={!searching && active === c.id ? 'true' : undefined} onClick={() => goChapter(c.id)}>
                <span className="mn-chip__num" aria-hidden>{roman(i + 1)}</span>
                {c.title}
              </button>
            ))}
          </nav>
        </div>
      </div>

      {results ? (
        <section className="mn-results site-container" aria-live="polite">
          <p className="mn-results__head">
            {results.count ? <>Tìm thấy <b>{results.count}</b> món cho “{query.trim()}”</> : null}
          </p>
          {!results.count ? (
            <div className="mn-empty">
              <SearchX size={36} aria-hidden />
              <p className="site-display">Không tìm thấy món phù hợp</p>
              <p>Thử từ khóa khác, hoặc xem cả thực đơn.</p>
              <button type="button" className="site-btn site-btn-line" onClick={() => setQuery('')}>Xem cả thực đơn</button>
            </div>
          ) : null}
          {results.groups.map((g) => (
            <div key={g.id} className="mn-results__group">
              <h2 className="mn-results__title site-display">{g.title}</h2>
              <ul className="mn-rows">
                {g.items.map((i) => <DishRow key={i.id} item={i} suggested={g.pick?.id === i.id} {...rowProps} />)}
              </ul>
            </div>
          ))}
          {results.sets.length ? (
            <div className="mn-results__group">
              <h2 className="mn-results__title site-display">Set menu</h2>
              <ul className="mn-sets">{results.sets.map((s) => <SetCard key={s.id} set={s} {...rowProps} />)}</ul>
            </div>
          ) : null}
        </section>
      ) : (
        <>
          {chapters.map((c) => (
            <section key={c.id} id={chapterId(c.id)} data-chapter={c.id} className="mn-chapter" aria-labelledby={`${chapterId(c.id)}-t`}>
              <ChapterBanner
                num={c.chapter}
                title={c.title}
                titleId={`${chapterId(c.id)}-t`}
                image={c.image}
                caption={c.pick ? { kicker: 'Gợi ý của bếp', name: c.pick.name, price: c.pick.price, from: c.pick.priceFrom } : null}
                onOpen={c.pick ? () => setDetailKey(c.pick!.id) : undefined}
              />
              <div className="site-container">
                <ul className="mn-rows">
                  {c.items.map((i) => <DishRow key={i.id} item={i} suggested={c.pick?.id === i.id} {...rowProps} />)}
                </ul>
              </div>
            </section>
          ))}
          {menu.sets.length ? (
            <section id={chapterId(SET_ID)} data-chapter={SET_ID} className="mn-chapter" aria-labelledby="chuong-set-t">
              <ChapterBanner num={setChapter} title="Set menu" titleId="chuong-set-t" image={setCover}
                caption={{ kicker: 'Cho nhóm & cặp đôi', name: 'Trọn bữa, giá ưu đãi hơn gọi lẻ', price: null, from: false }} />
              <div className="site-container">
                <ul className="mn-sets">{menu.sets.map((s) => <SetCard key={s.id} set={s} {...rowProps} />)}</ul>
              </div>
            </section>
          ) : null}
        </>
      )}

      <section className="mn-end">
        <span className="mn-orn" aria-hidden><i /></span>
        <p className="mn-end__title site-display">Món ngon nhất là món <em>dùng ngay tại bàn</em></p>
        <p className="mn-end__copy">Món có thể thay đổi theo mùa và lượng hàng trong ngày.</p>
        <div className="mn-end__actions">
          <Link to="/#dat-ban" className="site-btn site-btn-gold"><CalendarDays size={16} aria-hidden /> Đặt bàn</Link>
          {site.contact.phone ? (
            <a href={`tel:${site.contact.phone.replace(/\s+/g, '')}`} className="site-btn site-btn-line"><Phone size={16} aria-hidden /> {site.contact.phone}</a>
          ) : null}
        </div>
      </section>

      {detail ? <DishDetail target={detail} onClose={closeDetail} /> : null}
    </div>
  );
}

/** Ảnh lớn mở đầu chương: tràn ngang, số chương + tên danh mục ở giữa, món gợi ý ở góc dưới. Không có ảnh → dải hoa văn. */
function ChapterBanner({ num, title, titleId, image, caption, onOpen }: {
  num: number;
  title: string;
  titleId: string;
  image: string | null;
  caption: { kicker: string; name: string; price: number | null; from: boolean } | null;
  onOpen?: () => void;
}) {
  return (
    <div className={cn('mn-banner', !image && 'mn-banner--plain')}>
      {image ? <img className="mn-banner__img" src={thumb(image, 960)} alt="" loading="lazy" decoding="async" /> : null}
      <div className="mn-banner__head">
        <span className="mn-banner__num site-display">Chương {roman(num)}</span>
        <h2 id={titleId} className="mn-banner__title site-display">{title}</h2>
        <span className="mn-orn" aria-hidden><i /></span>
      </div>
      {image && caption ? (
        <div className="mn-banner__cap">
          <span className="mn-banner__kicker">{caption.kicker}</span>
          <span className="mn-banner__dish site-display">{caption.name}</span>
          {caption.price !== null ? <span className="mn-banner__price">{caption.from ? 'từ ' : ''}{formatCurrency(caption.price)}</span> : null}
        </div>
      ) : null}
      {image && onOpen && caption ? (
        <button type="button" className="mn-banner__open" onClick={onOpen}>
          <span className="sr-only">Xem chi tiết {caption.name}</span>
        </button>
      ) : null}
    </div>
  );
}

function DishRow({ item, suggested, highlight, onOpen }: { item: PublicMenuItem; suggested: boolean; highlight: string | null; onOpen: (key: string) => void }) {
  const desc = item.variants.length ? item.variants.join(' · ') : item.description;
  return (
    <li id={rowId(item.id)} className={cn('mn-row', item.soldOut && 'mn-row--soldout', highlight === item.id && 'mn-row--flash')}>
      <button type="button" className="mn-row__btn" onClick={() => onOpen(item.id)}>
        <span className="mn-row__thumb" aria-hidden>
          {item.image ? <img src={thumb(item.image, 160)} alt="" loading="lazy" decoding="async" /> : <i />}
        </span>
        <span className="mn-row__body">
          <span className="mn-row__line">
            <span className="mn-row__name site-display">
              {suggested ? <span className="mn-row__star" aria-label="Gợi ý của bếp">✦ </span> : null}
              {item.name}
              {item.spicyLevel > 0 ? (
                <span className="mn-row__spicy" aria-label={`Độ cay ${item.spicyLevel}/3`}>
                  {Array.from({ length: item.spicyLevel }, (_, i) => <Flame key={i} size={12} aria-hidden />)}
                </span>
              ) : null}
            </span>
            <span className="mn-row__dots" aria-hidden />
            <span className="mn-row__price site-display">{item.priceFrom ? <small>từ </small> : null}{formatCurrency(item.price)}</span>
          </span>
          {item.soldOut || desc ? (
            <span className="mn-row__desc">
              {item.soldOut ? <span className="mn-badge">Tạm hết hôm nay</span> : null}
              {desc}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

function SetCard({ set, highlight, onOpen }: { set: PublicSetMenu; highlight: string | null; onOpen: (key: string) => void }) {
  const key = setKey(set.id);
  return (
    <li id={rowId(key)} className={cn('mn-set', highlight === key && 'mn-row--flash')}>
      <button type="button" className="mn-set__btn" onClick={() => onOpen(key)}>
        <span className="mn-set__media" aria-hidden>
          {set.image ? <img src={thumb(set.image, 480)} alt="" loading="lazy" decoding="async" /> : <i />}
          {set.sellFrom && set.sellTo ? (
            <span className="mn-set__time"><Clock size={12} aria-hidden /> {set.sellFrom.slice(0, 5)} – {set.sellTo.slice(0, 5)}</span>
          ) : null}
        </span>
        <span className="mn-set__body">
          <span className="mn-set__name site-display">{set.name}</span>
          <span className="mn-set__items">{set.items.join(' · ')}</span>
          <span className="mn-set__price site-display">
            {set.originalPrice > set.price ? <s>{formatCurrency(set.originalPrice)}</s> : null}
            {formatCurrency(set.price)}
          </span>
        </span>
      </button>
    </li>
  );
}
