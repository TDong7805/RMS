/**
 * Tên món gọn cho chỗ hiển thị chật (trang QR, khung chữ chạy website): bỏ phần trong ngoặc và khối lượng / dung tích.
 * Giỏ, hóa đơn, bếp vẫn dùng tên đầy đủ. Không phụ thuộc React để test bằng Node (tests-unit/qr-logic.test.mjs).
 */
const AMOUNT = /\s+(\d+(?:[.,]\d+)?\s?(?:g|kg|ml|l))\b\+?/i;

/** "Ribeye bò Úc 300g" → "Ribeye bò Úc"; "Nước suối (chai 500ml)" → "Nước suối". */
export function shortDishName(name: string): string {
  return name
    .replace(/\s*\([^)]*\)/g, '')
    .replace(new RegExp(AMOUNT.source, 'gi'), '')
    .trim();
}

/** Khẩu phần ghi trong tên ("Tomahawk bò Úc 1,1kg (2–3 người)" → "1,1kg"); không có thì null. */
export function portionOf(name: string): string | null {
  const m = name.replace(/\s*\([^)]*\)/g, '').match(AMOUNT);
  return m ? m[1].replace(/\s/g, '') : null;
}
