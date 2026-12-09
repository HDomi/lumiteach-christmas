<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import EventTitle from '../components/EventTitle.vue'
import GiftModal from '../components/GiftModal.vue'
import StatCards from '../components/StatCards.vue'
import WishTree from '../components/WishTree.vue'
import { useGiftStore } from '../lib/giftStore'
import { requestTiltPermission } from '../lib/parallax'
import { session } from '../lib/session'
import { EVENT_TITLE, type Gift } from '../lib/types'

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
</script>

<template>
  <main class="main" @click.once="requestTiltPermission">
    <section class="hero">
      <p class="tag">{{ s.eventTag }}</p>
      <h1 class="title"><EventTitle :text="EVENT_TITLE" /></h1>
      <p class="sub">{{ s.eventSubtitle }}</p>
    </section>

    <div v-if="!ready" class="loading" aria-busy="true">트리를 불러오는 중…</div>

    <template v-else>
      <div class="tree-area">
        <div class="tree-box">
          <WishTree :gifts="gifts" :highlight-id="focusId" @select="selected = $event" />
          <p v-if="giftsReady && !gifts.length" class="empty">첫 번째 소원을 걸어 주세요 ✨</p>
        </div>
      </div>

      <div class="bottom">
        <StatCards class="stats" :count="gifts.length" :deadline="s.deadline" :open="!registrationClosed" />

        <div class="cta">
          <template v-if="session.memberId">
            <RouterLink v-if="!registrationClosed" to="/register" class="btn btn-primary btn-block big">🎁 나의 소원 걸기</RouterLink>
            <button v-else class="btn btn-primary btn-block big" disabled>소원 등록이 마감되었어요</button>
          </template>
          <RouterLink v-else-if="session.isAdmin" to="/admin" class="btn btn-ghost btn-block big">관리자 화면으로</RouterLink>
          <div v-else class="guest">
            <p>공유받은 <strong>초대 링크</strong>로 참여하면 소원을 걸 수 있어요</p>
            <RouterLink to="/join" class="small-link">다른 기기에서 이미 참여했어요 →</RouterLink>
          </div>
        </div>

        <p class="foot">
          <template v-if="session.member">{{ session.member.nickname }}님, </template>여러분의 소원으로 루미의 크리스마스를 완성해주세요.
          <RouterLink to="/gifts" class="more">전체 목록 →</RouterLink>
        </p>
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
.loading { text-align: center; padding: 140px 0; color: var(--text-dim); }

.tree-area { display: flex; justify-content: center; margin: 18px auto 10px; }
.tree-box { position: relative; width: min(100%, 640px); }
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

.bottom { display: flex; flex-direction: column; gap: 16px; }
.cta { text-align: center; }
.big { font-size: 19px; padding: 18px; border-radius: 16px; }
.guest {
  padding: 16px;
  border-radius: var(--radius);
  background: rgba(16, 27, 52, 0.78);
  backdrop-filter: blur(6px);
}
.guest p { margin: 0 0 6px; line-height: 1.5; }
.small-link { color: var(--gold); font-size: 14px; }
.foot { margin: 0; text-align: center; color: var(--text-dim); font-size: 14px; line-height: 1.6; }
.more { color: var(--gold); margin-left: 6px; white-space: nowrap; }

/*
 * 가로 화면 (16:9 모니터 · TV 등): 스크롤 없이 한 화면.
 * 위: 제목 / 가운데: 남은 높이를 다 쓰는 트리 / 아래: 통계 2칸 + 버튼 한 줄
 * 아래 줄의 세 칸은 같은 높이로 늘리고, 안내 문구는 그 아래 한 줄로 가운데 둔다.
 */
@media (min-width: 900px) and (min-aspect-ratio: 4/3) {
  .main {
    width: min(100%, 1280px);
    height: calc(100dvh - var(--header-h, 58px));
    display: flex;
    flex-direction: column;
    padding: clamp(10px, 2vh, 24px) 24px clamp(12px, 2.4vh, 28px);
    overflow: hidden;
  }
  .tag { font-size: clamp(12px, 1.6vh, 17px); }
  .title { margin: 0.6vh 0; font-size: clamp(26px, 4.2vh, 46px); }
  .sub { font-size: clamp(13px, 1.8vh, 18px); }
  .tree-area { flex: 1; min-height: 0; margin: 1vh 0; }
  .tree-box { height: 100%; width: auto; aspect-ratio: 1000 / 1100; max-width: 100%; }
  .bottom {
    flex: none;
    display: grid;
    grid-template-columns: 2fr 1.3fr;
    align-items: stretch;
    gap: 10px 14px;
    width: min(100%, 1000px);
    margin: 0 auto;
  }
  .stats :deep(.stat) { padding: clamp(8px, 1.4vh, 18px) 12px; gap: 4px; }
  .stats :deep(.value) { font-size: clamp(20px, 3vh, 30px); }
  .cta { display: flex; flex-direction: column; }
  .cta > * { flex: 1; }
  .big { padding: clamp(12px, 1.8vh, 20px); }
  .guest {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: clamp(8px, 1.4vh, 18px) 14px;
  }
  .guest p { margin: 0; }
  .foot { grid-column: 1 / -1; font-size: 13px; }
}
</style>
