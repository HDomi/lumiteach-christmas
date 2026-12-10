<script setup lang="ts">
import EventTitle from '../components/EventTitle.vue'
import GuideContent from '../components/GuideContent.vue'
import { session } from '../lib/session'
import { EVENT_TITLE } from '../lib/types'
</script>

<template>
  <main class="page">
    <p class="kicker">{{ session.settings.eventTag }}</p>
    <h1 class="page-title"><EventTitle :text="EVENT_TITLE" /> 행사 안내</h1>
    <p class="page-desc">한 해 동안 고생한 루미티치 구성원들과 함께하는 연말 대만찬 & 크리스마스 선물 뽑기!</p>

    <GuideContent />

    <div class="center cta">
      <RouterLink v-if="session.memberId" to="/register" class="btn btn-primary">🎁 나의 소원 걸기</RouterLink>
      <RouterLink v-else-if="!session.isAdmin" to="/join" class="btn btn-ghost">다른 기기에서 이미 참여했어요</RouterLink>
    </div>
  </main>
</template>

<style scoped>
.kicker { color: var(--text-dim); margin: 8px 0 0; font-size: 13px; letter-spacing: 0.03em; }
.cta { margin-top: 16px; }
</style>
