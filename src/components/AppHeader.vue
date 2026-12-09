<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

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
</script>

<template>
  <header ref="el" class="header">
    <nav class="nav">
      <RouterLink to="/">홈</RouterLink>
      <RouterLink to="/guide">행사 안내</RouterLink>
      <RouterLink to="/gifts">선물 목록</RouterLink>
      <RouterLink to="/admin" class="admin">관리자</RouterLink>
    </nav>
  </header>
</template>

<style scoped>
.header {
  position: relative;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  width: min(100% - 40px, 1200px);
  margin: 0 auto;
  padding: max(18px, env(safe-area-inset-top)) 0 16px;
  border-bottom: 1px solid var(--line);
}
.nav { display: flex; gap: 18px; }
.nav a { color: var(--text); text-decoration: none; font-size: 15px; opacity: 0.85; }
.nav a.router-link-exact-active { opacity: 1; text-decoration: underline; text-underline-offset: 6px; }
.nav .admin { color: #ffb4a8; }
</style>
