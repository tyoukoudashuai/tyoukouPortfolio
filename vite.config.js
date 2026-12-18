import { defineConfig } from 'vite';

// 只在本机开启预览。端口占用时，Vite 自动尝试下一个。
export default defineConfig(({ command, isPreview }) => ({
  // 开发时沿用根路径，构建和预览使用 GitHub Pages 的仓库子目录。
  base: command === 'build' || isPreview ? '/tyoukouPortfolio/' : '/',
  server: { host: '127.0.0.1', port: 5191 },
  preview: { host: '127.0.0.1' }
}));

