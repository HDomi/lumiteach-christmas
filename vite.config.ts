import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 프로젝트 페이지(https://hdomi.github.io/lumiteach-christmas/) 기준 경로
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/lumiteach-christmas/' : '/',
  plugins: [vue()],
  server: { host: true, port: 5173 },
  // three.js 는 배경 전용 청크로 따로 불러온다 (약 600KB, gzip 150KB)
  build: { chunkSizeWarningLimit: 700 },
}))
