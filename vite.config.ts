import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 프로젝트 페이지(https://hdomi.github.io/lumiteach-christmas/) 기준 경로
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/lumiteach-christmas/' : '/',
  plugins: [vue()],
  server: { host: true, port: 5173 },
  // 나중에 불러오는(동적 import) 의존성은 미리 묶어 둔다. 실행 중에 새로 발견되면
  // 개발 서버가 묶음을 다시 만들면서 이미 열린 페이지의 import 가 504 로 실패한다
  optimizeDeps: { include: ['planck', 'three', 'qrcode'] },
  // three.js 는 배경 전용 청크로 따로 불러온다 (약 600KB, gzip 150KB)
  build: { chunkSizeWarningLimit: 700 },
}))
