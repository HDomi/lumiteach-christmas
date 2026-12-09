<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GiftModal from '../components/GiftModal.vue'
import StatCards from '../components/StatCards.vue'
import WishTree from '../components/WishTree.vue'
import { useGiftStore } from '../lib/giftStore'
import { requestTiltPermission } from '../lib/parallax'
import { canView, session } from '../lib/session'
import type { Gift } from '../lib/types'

const route = useRoute()
const router = useRouter()
const { gifts, giftsReady } = useGiftStore()
const selected = ref<Gift | null>(null)
const focusId = ref<string | null>(null)

const s = computed(() => session.settings)
const ready = computed(() => session.profileReady && session.settingsReady)
const registrationClosed = computed(
  () => !s.value.registrationOpen || (s.value.deadline > 0 && Date.now() > s.value.deadline),
)

// 방금 건 선물로 이동해 왔으면 잠깐 강조
watch(
  () => route.query.focus,
  (id) => {
    if (typeof id !== 'string') return
    focusId.value = id
    window.setTimeout(() => {
      focusId.value = null
      router.replace({ query: {} })
    }, 4500)
  },
  { immediate: true },
)

function select(g: Gift) {
  selected.value = g
}
</script>

<template>
  <main class="main" @click.once="requestTiltPermission">
    <section class="hero">
      <p class="tag">{{ s.eventTag }}</p>
      <h1 class="title">{{ s.eventTitle }}</h1>
      <p class="sub">{{ s.eventSubtitle }}</p>
    </section>

    <template v-if="!ready">
      <div class="loading" aria-busy="true">트리를 불러오는 중…</div>
    </template>

    <!-- 초대받지 않은 방문자 -->
    <template v-else-if="!canView">
      <div class="tree-wrap locked">
        <WishTree :gifts="[]" />
      </div>
      <div class="card locked-card">
        <h2>🔒 초대받은 루미티치 구성원만 볼 수 있어요</h2>
        <p class="muted">공유받은 <strong>초대 링크</strong>로 들어와 닉네임을 정하면 트리에 소원을 걸 수 있어요.</p>
        <RouterLink to="/join" class="btn btn-ghost btn-block">다른 기기에서 이미 참여했어요</RouterLink>
      </div>
    </template>

    <template v-else>
      <div class="tree-wrap">
        <WishTree :gifts="gifts" :highlight-id="focusId" @select="select" />
        <p v-if="giftsReady && !gifts.length" class="empty">첫 번째 소원을 걸어 주세요 ✨</p>
      </div>

      <StatCards :count="gifts.length" :deadline="s.deadline" :open="!registrationClosed" />

      <div class="cta">
        <RouterLink v-if="session.memberId && !registrationClosed" to="/register" class="btn btn-primary btn-block big">
          🎁 나의 소원 걸기
        </RouterLink>
        <button v-else-if="session.memberId" class="btn btn-primary btn-block big" disabled>소원 등록이 마감되었어요</button>
        <RouterLink v-else-if="session.isAdmin" to="/admin" class="btn btn-ghost btn-block">관리자 화면으로</RouterLink>
        <p class="foot">
          <template v-if="session.member">{{ session.member.nickname }}님, </template>여러분의 소원으로 루미의 크리스마스를 완성해주세요.
        </p>
        <RouterLink to="/gifts" class="more">전체 선물 목록 보기 →</RouterLink>
      </div>
    </template>

    <GiftModal v-if="selected" :gift="selected" @close="selected = null" />
  </main>
</template>

<style scoped>
.main {
  position: relative;
  z-index: 2;
  width: min(100%, 720px);
  margin: 0 auto;
  padding: 26px 20px 48px;
}
.hero { text-align: center; }
.tag { margin: 0; color: var(--text-dim); letter-spacing: 0.03em; font-size: clamp(13px, 2.6vw, 17px); }
.title { margin: 12px 0 10px; font-size: clamp(28px, 6vw, 40px); font-weight: 800; color: var(--cream); }
.sub { margin: 0; color: var(--text); opacity: 0.9; font-size: clamp(14px, 2.8vw, 17px); }
.tree-wrap {
  position: relative;
  margin: 18px auto 10px;
  width: min(100%, 640px);
}
@media (min-width: 700px) {
  /* 데스크톱에서는 한 화면 안에 트리 전체가 들어오게 높이 기준으로 줄인다 */
  .tree-wrap { width: min(100%, 640px, max(360px, (100svh - 300px) * 0.909)); }
}
.tree-wrap.locked { opacity: 0.55; filter: saturate(0.7); pointer-events: none; }
.empty {
  position: absolute;
  left: 0;
  right: 0;
  top: 46%;
  margin: 0;
  text-align: center;
  font-weight: 700;
  color: var(--cream);
  text-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
}
.loading { text-align: center; padding: 140px 0; color: var(--text-dim); }
.cta { margin-top: 16px; text-align: center; }
.big { font-size: 19px; padding: 18px; border-radius: 16px; }
.foot { margin: 16px 0 6px; color: var(--text-dim); }
.more { color: var(--gold); font-size: 14px; }
.locked-card { margin-top: -40px; position: relative; text-align: center; }
.locked-card h2 { font-size: 18px; margin: 0 0 8px; }
.locked-card p { margin: 0 0 16px; line-height: 1.6; }
</style>
