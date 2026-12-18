import { defineConfig } from 'vite';

// 只在本机开启预览。端口占用时，Vite 自动尝试下一个。
export default defineConfig({
  server: { host: '127.0.0.1', port: 5191 },
  preview: { host: '127.0.0.1' }
});

