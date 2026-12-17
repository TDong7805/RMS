import type { PublicMenuItem, PublicSetMenu } from '@/types';

/** Bỏ dấu tiếng Việt + chữ thường: "Bít tết" → "bit tet" (tìm món không cần gõ dấu). */
export const normalizeVi = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();

/** Từ khóa → các chữ đã bỏ dấu; món khớp khi chứa ĐỦ các chữ (theo bất kỳ thứ tự nào) trong tên / mô tả / loại / danh mục. */
export const keywordWords = (q: string) => normalizeVi(q).split(/\s+/).filter(Boolean);

const has = (haystack: string, words: string[]) => words.every((w) => haystack.includes(w));

export const itemMatches = (i: PublicMenuItem, category: string, words: string[]) =>
  has(normalizeVi([i.name, i.description, i.variants.join(' '), category].join(' ')), words);

export const setMatches = (s: PublicSetMenu, words: string[]) =>
  has(normalizeVi([s.name, s.description, s.items.join(' '), 'set menu combo'].join(' ')), words);
