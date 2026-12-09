<script setup lang="ts">
// 회의실 TV 화면: 큰 트리 + 실시간 등록 알림 + 초대 QR + 추첨 연출
import QRCode from 'qrcode'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DrawOverlay from '../components/DrawOverlay.vue'
import WishTree from '../components/WishTree.vue'
import { fetchDisplay, registerDisplayViewer, subscribeDraw, type DrawState } from '../lib/api'
import { dday, won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import { inviteLink } from '../lib/links'
import { setAutoParallax } from '../lib/parallax'
import { canView, session, whenProfileReady } from '../lib/session'

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const status = ref<'checking' | 'ok' | 'invalid'>('checking')
const { gifts } = useGiftStore()
const s = computed(() => session.settings)

/* 접속 확인: TV 코드가 켜져 있으면 이 기기를 '보기 전용'으로 등록 */
let checking = false
async function ensureAccess() {
  if (checking) return
  checking = true
  try {
    await whenProfileReady()
    if (canView.value) {
      status.value = 'ok'
      return
    }
    const d = await fetchDisplay(code.value).catch(() => null)
    if (!d?.active || !session.uid) {
      status.value = 'invalid'
      return
    }
    await registerDisplayViewer(session.uid, code.value)
    status.value = 'ok'
  } catch {
    status.value = canView.value ? 'ok' : 'invalid'
  } finally {
    checking = false
  }
}
onMounted(() => {
  setAutoParallax(true)
  ensureAccess()
})
// 로그인 상태가 바뀌거나(같은 브라우저의 다른 탭 등) 어드민이 링크를 껐다 켜면 다시 확인
watch(
  () => [session.profileReady, canView.value, session.uid] as const,
  ([ready, can]) => {
    if (!ready) return
    if (can) status.value = 'ok'
    else ensureAccess()
  },
)

/* 하이라이트: 몇 초마다 오너먼트 하나씩 크게 */
const highlight = ref<string | null>(null)
let hlIdx = 0
const hlTimer = window.setInterval(() => {
  if (!gifts.value.length) return (highlight.value = null)
  hlIdx = (hlIdx + 1) % gifts.value.length
  highlight.value = gifts.value[hlIdx].id
}, 6000)

/* 새 소원 알림 */
const banner = ref<string | null>(null)
let known: Set<string> | null = null
let bannerTimer = 0
watch(gifts, (list) => {
  const ids = new Set(list.map((g) => g.id))
  if (known && list.length) {
    const fresh = list.find((g) => !known!.has(g.id))
    if (fresh) {
      banner.value = `🎁 ${fresh.anonymous ? '누군가' : `${fresh.displayName}님`}이 '${fresh.name}' 소원을 걸었어요!`
      highlight.value = fresh.id
      window.clearTimeout(bannerTimer)
      bannerTimer = window.setTimeout(() => (banner.value = null), 6000)
    }
  }
  if (list.length || known) known = ids
})
const recent = computed(() => gifts.value.slice(0, 5))

/* 초대 QR */
const qr = ref<string | null>(null)
watch(
  () => [s.value.showInviteQr, s.value.qrInviteCode] as const,
  async ([show, c]) => {
    qr.value = show && c ? await QRCode.toDataURL(inviteLink(c), { margin: 1, width: 360, color: { dark: '#0b1530', light: '#f4e7c5' } }) : null
  },
  { immediate: true },
)

/* 추첨 */
const draw = ref<DrawState>({ participants: [], results: [], current: null })
let unsubDraw: (() => void) | null = null
watch(
  status,
  (v) => {
    unsubDraw?.()
    unsubDraw = v === 'ok' ? subscribeDraw((d) => (draw.value = d)) : null
  },
  { immediate: true },
)

/* 화면 꺼짐 방지 · 커서 숨김 · 전체화면 */
let wake: WakeLockSentinel | null = null
async function keepAwake() {
  try {
    wake = await navigator.wakeLock?.request('screen')
  } catch {
    /* 지원 안 하면 무시 */
  }
}
const onVis = () => document.visibilityState === 'visible' && keepAwake()
const idle = ref(false)
let idleTimer = 0
const onMove = () => {
  idle.value = false
  window.clearTimeout(idleTimer)
  idleTimer = window.setTimeout(() => (idle.value = true), 3000)
}
onMounted(() => {
  keepAwake()
  document.addEventListener('visibilitychange', onVis)
  window.addEventListener('pointermove', onMove)
  onMove()
})
onBeforeUnmount(() => {
  setAutoParallax(false)
  window.clearInterval(hlTimer)
  window.clearTimeout(bannerTimer)
  window.clearTimeout(idleTimer)
  unsubDraw?.()
  wake?.release().catch(() => {})
  document.removeEventListener('visibilitychange', onVis)
  window.removeEventListener('pointermove', onMove)
})
const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
</script>

<template>
  <main :class="['tv', { idle }]">
    <div v-if="status === 'checking'" class="msg">TV 화면을 준비하는 중…</div>
    <div v-else-if="status === 'invalid'" class="msg">
      <h1>사용할 수 없는 TV 링크예요</h1>
      <p class="muted">관리자 화면의 '초대 · TV 링크' 탭에서 링크가 켜져 있는지 확인해 주세요.</p>
    </div>

    <template v-else>
      <section class="stage">
        <div class="tree">
          <WishTree :gifts="gifts" mode="tv" :highlight-id="highlight" />
        </div>
      </section>

      <aside class="side">
        <p class="tag">{{ s.eventTag }}</p>
        <h1 class="title">{{ s.eventTitle }}</h1>
        <p class="sub">{{ s.eventSubtitle }}</p>

        <div class="stats">
          <div><span>등록된 소원</span><strong>{{ gifts.length }}개</strong></div>
          <div><span>등록 마감</span><strong>{{ s.registrationOpen ? dday(s.deadline) : '마감' }}</strong></div>
        </div>

        <ul v-if="recent.length" class="recent">
          <li v-for="g in recent" :key="g.id">
            <span class="who">{{ g.anonymous ? '익명' : g.displayName }}</span>
            <span class="what">{{ g.name }}</span>
            <span class="price">{{ won(g.price) }}</span>
          </li>
        </ul>

        <div v-if="qr" class="qr">
          <img :src="qr" alt="초대 링크 QR" />
          <p>폰으로 찍고<br /><strong>나의 소원 걸기</strong></p>
        </div>
      </aside>

      <Transition name="banner">
        <div v-if="banner" class="banner">{{ banner }}</div>
      </Transition>

      <DrawOverlay :state="draw" :gifts="gifts" />
      <button class="fs" type="button" @click="fullscreen">⛶ 전체화면</button>
    </template>
  </main>
</template>

<style scoped>
.tv {
  position: relative;
  z-index: 2;
  height: 100dvh;
  display: grid;
  grid-template-columns: 1fr minmax(320px, 30vw);
  gap: 2vw;
  padding: 3vh 3vw;
  overflow: hidden;
}
.tv.idle { cursor: none; }
.msg { grid-column: 1 / -1; align-self: center; text-align: center; font-size: 2.4vh; }
.stage { display: grid; place-items: end center; min-height: 0; }
.tree { width: min(100%, calc((100dvh - 6vh) * 0.909)); }
.side { align-self: center; display: flex; flex-direction: column; gap: 2.2vh; }
.tag { margin: 0; color: var(--text-dim); font-size: 1.7vh; letter-spacing: 0.05em; }
.title { margin: 0; font-size: 5.4vh; font-weight: 900; color: var(--cream); line-height: 1.15; }
.sub { margin: 0; font-size: 2vh; opacity: 0.9; }
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2vh; }
.stats div { padding: 1.8vh; border-radius: 1.6vh; background: rgba(16, 27, 52, 0.78); text-align: center; backdrop-filter: blur(6px); }
.stats span { display: block; color: var(--text-dim); font-size: 1.6vh; }
.stats strong { font-size: 4vh; color: var(--cream); }
.recent { list-style: none; margin: 0; padding: 1.4vh 1.8vh; border-radius: 1.6vh; background: rgba(8, 14, 30, 0.6); display: flex; flex-direction: column; gap: 1vh; }
.recent li { display: grid; grid-template-columns: auto 1fr auto; gap: 1vh; font-size: 1.8vh; align-items: baseline; }
.who { color: var(--gold); font-weight: 700; }
.what { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.price { color: var(--text-dim); }
.qr { display: flex; align-items: center; gap: 2vh; padding: 1.6vh; border-radius: 1.6vh; background: rgba(244, 231, 197, 0.08); }
.qr img { width: 16vh; height: 16vh; border-radius: 1vh; }
.qr p { margin: 0; font-size: 2.1vh; line-height: 1.5; }
.qr strong { color: var(--gold); font-size: 2.6vh; }
.banner {
  position: fixed;
  left: 50%;
  bottom: 5vh;
  transform: translateX(-50%);
  z-index: 40;
  padding: 2vh 4vh;
  border-radius: 999px;
  background: var(--red);
  color: #fff4e4;
  font-size: 2.8vh;
  font-weight: 800;
  box-shadow: 0 2vh 6vh rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}
.banner-enter-active, .banner-leave-active { transition: all 0.5s cubic-bezier(0.3, 1.4, 0.5, 1); }
.banner-enter-from, .banner-leave-to { opacity: 0; transform: translate(-50%, 4vh); }
.fs {
  position: fixed;
  right: 2vh;
  top: 2vh;
  z-index: 70;
  border: 1px solid var(--line);
  background: rgba(6, 12, 28, 0.6);
  border-radius: 1vh;
  padding: 0.8vh 1.4vh;
  cursor: pointer;
  transition: opacity 0.4s;
}
.idle .fs { opacity: 0; }
@media (max-aspect-ratio: 1/1) {
  .tv { grid-template-columns: 1fr; grid-template-rows: auto 1fr; height: auto; min-height: 100dvh; }
  .side { order: -1; }
}
</style>
