/**
 * Trang chủ "Bếp than đêm": câu chuyện miếng bò khi lướt rồi tới quán và bàn của bạn, 5 mốc theo thứ tự.
 * anchor = id của section (chặng cuối giữ id "dat-ban" vì goToReservation() cuộn tới #dat-ban).
 */
export type StageId = 'song' | 'lua' | 'dia' | 'quan' | 'ban';
export type StageDef = { id: StageId; anchor: string; label: string };

export const STAGES: readonly StageDef[] = [
  { id: 'song', anchor: 'chang-song', label: 'Sống' },
  { id: 'lua', anchor: 'chang-lua', label: 'Lửa' },
  { id: 'dia', anchor: 'chang-dia', label: 'Đĩa' },
  { id: 'quan', anchor: 'gioi-thieu', label: 'Quán' },
  { id: 'ban', anchor: 'dat-ban', label: 'Bàn' },
];

/**
 * Ảnh từng chặng: đã tách nền (nền trong suốt để màu nền của chặng hiện quanh món), nguồn ở NGUON_ANH.md; tạo lại theo
 * backend/database/seed-images/website/PROMPT_ANH_BEP_THAN.md. Lưu dạng WebP cho nhẹ (ảnh gốc PNG/JPEG nén lại, giữ nền trong
 * suốt): thay ảnh thì nén sang .webp cùng tên.
 */
export const BT_IMG = {
  song: '/images/site/bep-than/song.webp',
  vi: '/images/site/bep-than/vi.webp',
  dia: '/images/site/bep-than/dia.webp',
  diaPho: '/images/site/bep-than/dia-pho.webp',
  diaGoi: '/images/site/bep-than/dia-goi.webp',
  /** Mặt bàn gỗ tròn (ảnh vuông 2048, có viền thừa ngoài mép bàn; trang cắt lấy hình tròn bên trong). */
  banGo: '/images/site/bep-than/ban-go.webp',
} as const;

/** "90 phút" → "1 giờ 30 phút"; tròn giờ thì chỉ ghi giờ. */
export function durationText(min: number): string {
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}
