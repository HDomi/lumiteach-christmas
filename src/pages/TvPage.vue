<script setup lang="ts">
// 회의실 TV 화면: 큰 트리 + 실시간 등록 알림 + 초대 QR + 추첨 연출
import QRCode from 'qrcode'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DrawOverlay from '../components/DrawOverlay.vue'
import TvIntro from '../components/TvIntro.vue'
import WishTree from '../components/WishTree.vue'
import { subscribeDraw, watchDisplay, type DrawState } from '../lib/api'
import { dday, won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import { inviteLink } from '../lib/links'
import { setAutoParallax } from '../lib/parallax'
import { session, whenProfileReady } from '../lib/session'

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const status = ref<'checking' | 'ok' | 'invalid'>('checking')
const { gifts } = useGiftStore()
const s = computed(() => session.settings)

/* TV 링크가 켜져 있는 동안만 TV 화면을 보여 준다 (어드민은 항상) */
const displayActive = ref<boolean | null>(null)
let unsubDisplay: (() => void) | null = null
onMounted(async () => {
  setAutoParallax(true)
  await whenProfileReady()
  unsubDisplay = watchDisplay(code.value, (active) => (displayActive.value = active))
})
watch(
  () => [displayActive.value, session.isAdmin, session.profileReady] as const,
  ([active, admin, ready]) => {
    if (!ready) return
    if (admin || active) status.value = 'ok'
    else if (active === false) status.value = 'invalid'
  },
)

/* 인트로 영상: 이 기기에서 처음 한 번만 재생 (끝까지 보면 localStorage 에 기록), 못 쓰는 링크면 바로 걷는다.
   오른쪽 아래 버튼은 기록을 지우고 처음부터 다시 띄운다 (key 를 바꿔 새로 마운트) */
const INTRO_KEY = 'tv-intro-played'
const introPlayed = () => {
  try {
    return localStorage.getItem(INTRO_KEY) === '1'
  } catch {
    return false
  }
}
const intro = ref(!introPlayed())
const introKey = ref(0)
watch(status, (v) => v === 'invalid' && (intro.value = false))
function onIntroDone() {
  intro.value = false
  try {
    localStorage.setItem(INTRO_KEY, '1')
  } catch {
    /* 저장이 막혀 있으면 다음에 또 재생될 뿐 */
  }
}
function replayIntro() {
  try {
    localStorage.removeItem(INTRO_KEY)
  } catch {
    /* 무시 */
  }
  panelOpen.value = false
  introKey.value++
  intro.value = true
}

/* 오른쪽 정보 패널: 기본은 나무만, 별을 누르면 열고 닫는다 */
const panelOpen = ref(false)
// 패널이 열려 있으면 패널 바깥(나무 영역)을 누를 때 닫는다. 별은 자체 토글이라 제외
function onStageClick(e: MouseEvent) {
  if (panelOpen.value && !(e.target as Element).closest('.star-hit')) panelOpen.value = false
}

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
  unsubDisplay?.()
  wake?.release().catch(() => {})
  document.removeEventListener('visibilitychange', onVis)
  window.removeEventListener('pointermove', onMove)
})
const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
</script>

<template>
  <main :class="['tv', { idle, open: panelOpen }]">
    <TvIntro v-if="intro" :key="introKey" :fade-in="introKey > 0" :ready="status === 'ok'" @done="onIntroDone" />
    <div v-if="status === 'checking'" class="msg">TV 화면을 준비하는 중…</div>
    <div v-else-if="status === 'invalid'" class="msg">
      <h1>사용할 수 없는 TV 링크예요</h1>
      <p class="muted">관리자 화면의 '초대 · TV 링크' 탭에서 링크가 켜져 있는지 확인해 주세요.</p>
    </div>

    <template v-else>
      <section class="stage" @click="onStageClick">
        <div class="tree">
          <WishTree
            :gifts="gifts"
            mode="tv"
            :highlight-id="highlight"
            star-button
            :star-active="panelOpen"
            @star="panelOpen = !panelOpen"
          />
        </div>
      </section>

      <aside class="side" :aria-hidden="!panelOpen" :inert="!panelOpen">
        <div class="side-inner">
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
        </div>
      </aside>

      <Transition name="banner">
        <div v-if="banner" class="banner">{{ banner }}</div>
      </Transition>

      <DrawOverlay :state="draw" :gifts="gifts" />
      <button class="fs" type="button" @click="fullscreen">⛶ 전체화면</button>
      <button v-if="!intro" class="replay" type="button" title="인트로 다시 재생" @click="replayIntro">↻ 인트로</button>
    </template>
  </main>
</template>

<style scoped>
.tv {
  --panel-w: max(340px, 30vw);
  --slide: 0.6s cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  z-index: 2;
  height: 100dvh;
  display: flex;
  overflow: hidden;
}
.tv.idle { cursor: none; }
.msg { flex: 1; align-self: center; text-align: center; font-size: 2.4vh; }
/* 나무 영역: 패널이 열리면 줄어들어 나무가 왼쪽으로 밀려난다 */
.stage { flex: 1 1 0; min-width: 0; display: grid; place-items: end center; padding: 3vh 3vw; }
.tree { width: min(100%, calc((100dvh - 6vh) * 0.909)); }
/* 정보 패널: 오른쪽 끝 · 위아래 끝까지 꽉 찬 dim 위에 내용을 올린다 */
.side {
  flex: 0 0 auto;
  width: 0;
  height: 100%;
  overflow: hidden;
  background: rgba(4, 8, 20, 0.72);
  backdrop-filter: blur(8px);
  box-shadow: -2vh 0 6vh rgba(0, 0, 0, 0.35);
  transition: width var(--slide);
}
.open .side { width: var(--panel-w); }
.side-inner {
  width: var(--panel-w);
  height: 100%;
  box-sizing: border-box;
  padding: 4vh 2.6vw;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2.2vh;
  opacity: 0;
  translate: 12% 0;
  transition: opacity 0.4s ease, translate var(--slide);
}
.open .side-inner { opacity: 1; translate: 0 0; transition-delay: 0.12s, 0s; }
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
  color: #ffffff;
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
/* 인트로 다시 재생: 오른쪽 아래에 작게, 커서가 멈추면 숨긴다 */
.replay {
  position: fixed;
  right: 2vh;
  bottom: 2vh;
  z-index: 70;
  border: 1px solid var(--line);
  background: rgba(6, 12, 28, 0.5);
  border-radius: 1vh;
  padding: 0.5vh 1.1vh;
  font-size: 1.4vh;
  opacity: 0.7;
  cursor: pointer;
  transition: opacity 0.4s;
}
.replay:hover { opacity: 1; }
.idle .replay { opacity: 0; }
</style>
