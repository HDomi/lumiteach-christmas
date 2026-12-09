<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { session } from '../lib/session'

const router = useRouter()
const isDev = import.meta.env.DEV // 로컬 개발 서버에서는 관리자 메뉴를 항상 보여 준다

// 메인 화면이 '헤더를 뺀 남은 높이'에 딱 맞도록 실제 헤더 높이를 CSS 변수로 알려 준다
const el = ref<HTMLElement>()
let ro: ResizeObserver | null = null
onMounted(() => {
  ro = new ResizeObserver(([e]) =>
    document.documentElement.style.setProperty('--header-h', `${Math.ceil(e.target.getBoundingClientRect().height)}px`),
  )
  if (el.value) ro.observe(el.value)
})
onBeforeUnmount(() => ro?.disconnect())

// 숨은 입구: 로고를 2초 안에 5번 누르면 어드민 비밀번호 화면으로
let taps: number[] = []
function onLogo(e: MouseEvent) {
  const now = Date.now()
  taps = [...taps.filter((t) => now - t < 2000), now]
  if (taps.length >= 5) {
    e.preventDefault()
    taps = []
    router.push({ name: 'admin' })
  }
}
</script>

<template>
  <header ref="el" class="header">
    <RouterLink to="/" class="logo" @click="onLogo">LUMITEACH</RouterLink>
    <nav class="nav">
      <RouterLink to="/guide">행사 안내</RouterLink>
      <RouterLink to="/gifts">선물 목록</RouterLink>
      <RouterLink v-if="session.isAdmin || isDev" to="/admin" class="admin">관리자</RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.header {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(100% - 40px, 1200px);
  margin: 0 auto;
  padding: max(18px, env(safe-area-inset-top)) 0 16px;
  border-bottom: 1px solid var(--line);
}
.logo {
  color: var(--gold);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-decoration: none;
  font-size: 18px;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation; /* 연속 탭이 확대로 바뀌지 않게 */
}
.nav { display: flex; gap: 18px; }
.nav a { color: var(--gold); text-decoration: none; font-size: 15px; opacity: 0.85; }
.nav a.router-link-exact-active { opacity: 1; text-decoration: underline; text-underline-offset: 6px; }
.nav .admin { color: #ffb4a8; }
</style>
