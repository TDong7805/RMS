import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0', // Cho phép máy khác trong mạng LAN mở thử.
    port: parseInt(process.env.VITE_PORT || '3000'),
    proxy: {
      // Gọi /api/... từ trình duyệt sẽ được chuyển sang backend Spring Boot.
      '/api': {
        target: `http://localhost:${process.env.BACKEND_PORT || '8080'}`,
        changeOrigin: true,
        // Gửi kèm X-Forwarded-For: backend biết IP thật của máy khách (chấm công kiểm tra WiFi quán).
        xfwd: true,
        // Với trình duyệt, trang và /api cùng một địa chỉ (qua proxy) nên không cần CORS. Bỏ header Origin
        // để backend không chặn khi mở bằng cổng khác hoặc IP mạng LAN (vd. máy tính bảng ở bếp: 192.168.x.x:3000).
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'));
        },
      },
      // Ảnh tải lên (ảnh món ăn...) do backend lưu và phục vụ.
      '/uploads': {
        target: `http://localhost:${process.env.BACKEND_PORT || '8080'}`,
        changeOrigin: true,
      },
      // Ảnh thu nhỏ của ảnh tải lên (backend ThumbnailController, lib/thumb.ts).
      '/anh-nho': {
        target: `http://localhost:${process.env.BACKEND_PORT || '8080'}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Tách thư viện thành các file riêng để trình duyệt cache lâu dài.
          'react-vendor': ['react', 'react-dom'],
          'router-vendor': ['react-router-dom'],
          // 14/12/2026 (bàn giao 4.1): chỉ còn các gói radix đang dùng; đã gỡ react-hook-form / zod / date-fns / cva.
          'ui-vendor': [
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu',
            '@radix-ui/react-popover',
            '@radix-ui/react-tabs',
            '@radix-ui/react-tooltip',
          ],
          'utils-vendor': ['axios', 'clsx', 'tailwind-merge', 'lucide-react'],
          'query-vendor': ['@tanstack/react-query'],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
});
