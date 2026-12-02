/**
 * Biểu tượng trợ lý tư vấn món: hai bong bóng chat tô đặc (bong bóng trước sáng, bong bóng sau xám ấm), viền tối tách hai
 * bong bóng. Luôn đặt trên nền than (nút tròn / ảnh đại diện trong khung chat). Dùng chung cho website (SiteAssistant) và
 * trang gọi món QR (QrAssistant).
 */
export function ChatBubbles({ size, front = '#ede6da', back = '#a39a92', edge = '#141110' }: { size: number; front?: string; back?: string; edge?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M11 8.5h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3.2l-3.6-3.2H11a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" fill={back} />
      <path
        d="M4 2.5h10a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2H8.6L5 16.2V13H4a2 2 0 0 1-2-2V4.5a2 2 0 0 1 2-2z"
        fill={front}
        stroke={edge}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
