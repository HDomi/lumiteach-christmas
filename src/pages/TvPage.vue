<script setup lang="ts">
// 회의실 TV 화면: 큰 트리 + 실시간 등록 알림 + 초대 QR + 추첨 연출
import QRCode from 'qrcode'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import DrawLineup from '../components/DrawLineup.vue'
import DrawRace from '../components/DrawRace.vue'
import type { RaceEntry } from '../race/raceEngine'
import TvIntro from '../components/TvIntro.vue'
import WishTree from '../components/WishTree.vue'
import { markDrawDone, subscribeDrawStage, watchDisplay, type DrawStage } from '../lib/api'
import { dday, won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import { inviteLink } from '../lib/links'
import { setAutoParallax } from '../lib/parallax'
import { sceneFaded } from '../lib/sceneFade'
import { session, whenProfileReady } from '../lib/session'
import titleImg from '../assets/draw-title.webp'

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
  if (stage.value) return
  if (panelOpen.value && !(e.target as Element).closest('.star-hit')) panelOpen.value = false
}

/* 하이라이트: 몇 초마다 오너먼트 하나씩 크게 */
const highlight = ref<string | null>(null)
let hlIdx = 0
const hlTimer = window.setInterval(() => {
  if (!gifts.value.length || stage.value) return (highlight.value = null)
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
    if (fresh && !stage.value) {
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

/* 추첨 무대: 어드민이 '추첨 시작'을 누르면 패널이 열리고 오너먼트가 떨어지며 카드가 세워진다.
   TV 를 새로 열었을 때 이미 진행 중이면 연출 없이 끝난 상태로 보여 준다 */
const stage = ref<DrawStage | null>(null)
const stageInstant = ref(false)
const gone = ref(new Set<string>())
const titleOn = ref(false)
/* 타이틀이 뜨고 약 2초 뒤 왼쪽(나무 · 타이틀)과 배경을 걷어 내고 오른쪽 상품 패널만 남긴다 */
const faded = ref(false)
let fadeTimer = 0
watch(titleOn, (on) => {
  window.clearTimeout(fadeTimer)
  if (!on) return (faded.value = false)
  // 타이틀은 0.25초 뒤부터 내려앉는다
  fadeTimer = window.setTimeout(() => (faded.value = true), stageInstant.value ? 0 : 2250)
})
/* 왼쪽이 다 비워지면(페이드 1.6초) 오너먼트 레이스를 띄운다. k번째 도착 → k등 카드 */
const raceOn = ref(false)
const winners = ref<Record<number, RaceEntry>>({})
let raceTimer = 0
watch(faded, (v) => {
  sceneFaded.value = v
  window.clearTimeout(raceTimer)
  if (v) raceTimer = window.setTimeout(() => (raceOn.value = true), stageInstant.value ? 0 : 1700)
  else {
    raceOn.value = false
    winners.value = {}
  }
})
function onRaceFinish(rank: number, entry: RaceEntry) {
  winners.value = { ...winners.value, [rank]: entry }
}
/* 레이스가 끝까지 끝나면 어드민 '추첨 완료' 표시용으로 한 번 적는다 (미리보기는 DB 를 건드리지 않음, TV 여러 대면 먼저 끝난 쪽만) */
let previewDraw = false
function onRaceDone() {
  if (previewDraw || !stage.value || stage.value.doneAt) return
  markDrawDone().catch(() => {})
}
const treeEl = ref<HTMLElement>()
let unsubDraw: (() => void) | null = null
watch(
  status,
  (v) => {
    unsubDraw?.()
    unsubDraw = null
    if (v !== 'ok') return
    // 로컬 개발 서버에서만: /tv/코드?preview=draw 로 DB 를 건드리지 않고 추첨 연출을 미리 본다
    if (import.meta.env.DEV && route.query.preview === 'draw') {
      previewDraw = true
      stageInstant.value = false
      stage.value = { phase: 'lineup', at: Date.now() }
      return
    }
    let first = true
    unsubDraw = subscribeDrawStage((st) => {
      // 같은 무대에 '추첨 완료'(doneAt)만 붙은 거면 연출은 그대로 둔다
      if (!first && st && stage.value && st.at === stage.value.at) return void (stage.value = st)
      stageInstant.value = first
      first = false
      gone.value = new Set()
      titleOn.value = false
      stage.value = st
      if (st) banner.value = null
    })
  },
  { immediate: true },
)
function onDetach(id: string) {
  gone.value = new Set([...gone.value, id])
  if (stageInstant.value) return
  // 오너먼트가 떨어져 나갈 때마다 트리가 움찔한다
  treeEl.value?.animate(
    [{ transform: 'none' }, { transform: 'rotate(-0.6deg) translateY(0.3%)' }, { transform: 'rotate(0.4deg)' }, { transform: 'none' }],
    { duration: 380, easing: 'ease-out' },
  )
}
/* '추첨 시작' 타이틀 주변에서 반짝이는 별 (자리 고정) */
const twinkle = (n: number) => ({
  left: `${12 + ((n * 37) % 76)}%`,
  top: `${22 + ((n * 53) % 50)}%`,
  animationDelay: `${0.9 + (n % 7) * 0.33}s`,
  scale: `${0.6 + (n % 4) * 0.25}`,
})
const sideOpen = computed(() => panelOpen.value || !!stage.value)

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
  window.clearTimeout(fadeTimer)
  window.clearTimeout(raceTimer)
  sceneFaded.value = false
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
  <main :class="['tv', { idle, open: sideOpen, lineup: !!stage, faded }]">
    <TvIntro v-if="intro" :key="introKey" :fade-in="introKey > 0" :ready="status === 'ok'" @done="onIntroDone" />
    <div v-if="status === 'checking'" class="msg">TV 화면을 준비하는 중…</div>
    <div v-else-if="status === 'invalid'" class="msg">
      <h1>사용할 수 없는 TV 링크예요</h1>
      <p class="muted">관리자 화면의 '초대 · TV 링크' 탭에서 링크가 켜져 있는지 확인해 주세요.</p>
    </div>

    <template v-else>
      <section class="stage" @click="onStageClick">
        <div ref="treeEl" class="tree">
          <WishTree
            :gifts="gifts"
            mode="tv"
            :highlight-id="stage ? null : highlight"
            :hidden-ids="gone"
            :star-button="!stage"
            :star-active="sideOpen"
            @star="panelOpen = !panelOpen"
          />
        </div>
        <Transition name="title">
          <div v-if="titleOn" class="draw-title" :class="{ instant: stageInstant }">
            <div class="rays" />
            <img class="title-img" :src="titleImg" alt="추첨 시작" />
            <i v-for="n in 14" :key="n" class="tw" :style="twinkle(n)" />
          </div>
        </Transition>
      </section>

      <aside class="side" :aria-hidden="!sideOpen" :inert="!sideOpen">
        <div v-if="stage" class="side-inner lineup-inner">
          <DrawLineup
            :gifts="gifts"
            :run-key="stage.at"
            :instant="stageInstant"
            :winners="winners"
            @hide="onDetach"
            @done="titleOn = true"
          />
        </div>
        <div v-else class="side-inner">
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

      <Transition name="race">
        <div v-if="raceOn && stage" class="race-area">
          <DrawRace :key="stage.at" :gifts="gifts" @finish="onRaceFinish" @done="onRaceDone" />
        </div>
      </Transition>

      <Transition name="banner">
        <div v-if="banner" class="banner">{{ banner }}</div>
      </Transition>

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
.stage { position: relative; flex: 1 1 0; min-width: 0; display: grid; place-items: end center; padding: 3vh 3vw; transition: opacity 1.6s ease; }
.faded .stage { opacity: 0; }
.tree { width: min(100%, calc((100dvh - 6vh) * 0.909)); }
/* 정보 패널: 오른쪽 끝 · 위아래 끝까지 꽉 찬 dim 위에 내용을 올린다 */
.side {
  flex: 0 0 auto;
  width: 0;
  height: 100%;
  overflow: hidden;
  /* backdrop-filter 는 뒤에서 매 프레임 움직이는 배경을 계속 다시 흐리게 해 무겁다: 불투명도로 대신 */
  background: rgba(4, 8, 20, 0.86);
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
/* 추첨 무대: 패널은 비운 채 열리고 카드만 세워진다 */
.lineup-inner { padding: 0; display: block; overflow: hidden; }
.lineup .side { background: rgba(4, 8, 20, 0.8); }

/* 카드가 다 세워지면 나무 영역만 어둡게 덮고 '추첨 시작' 타이틀 */
.draw-title {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: radial-gradient(ellipse at 50% 48%, rgba(10, 14, 30, 0.5), rgba(2, 4, 12, 0.82) 70%);
  pointer-events: none;
}
.rays {
  position: absolute;
  width: 160vmax;
  aspect-ratio: 1;
  background: repeating-conic-gradient(from 0deg, rgba(255, 220, 140, 0.13) 0deg 6deg, transparent 6deg 18deg);
  mask-image: radial-gradient(circle, #000 0%, transparent 42%);
  animation: rays-in 1.2s ease-out 0.3s both, spin 40s linear infinite;
}
@keyframes rays-in { from { opacity: 0; scale: 0.4; } }
@keyframes spin { to { rotate: 360deg; } }
.title-img {
  position: relative;
  width: min(92%, 120vh);
  animation:
    title-slam 1.1s cubic-bezier(0.2, 1.4, 0.4, 1) 0.25s both,
    title-float 4s ease-in-out 1.4s infinite;
}
@keyframes title-slam {
  0% { opacity: 0; scale: 2.6; filter: blur(2vh) brightness(3); }
  45% { opacity: 1; filter: blur(0) brightness(1.8); }
  100% { opacity: 1; scale: 1; filter: blur(0) brightness(1); }
}
@keyframes title-float {
  0%, 100% { translate: 0 0; filter: brightness(1); }
  50% { translate: 0 -1.2%; filter: brightness(1.18); }
}
.tw {
  position: absolute;
  width: 2.4vh;
  aspect-ratio: 1;
  background: #fff6dc;
  clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
  filter: drop-shadow(0 0 1vh #ffd98a);
  animation: tw 2.2s ease-in-out infinite both;
}
@keyframes tw {
  0%, 100% { opacity: 0; transform: scale(0.2) rotate(0deg); }
  50% { opacity: 1; transform: scale(1) rotate(90deg); }
}
.draw-title.instant .title-img,
.draw-title.instant .rays { animation-delay: 0s; }
.title-enter-active { transition: opacity 0.6s ease; }
.title-leave-active { transition: opacity 0.4s ease; }
.title-enter-from, .title-leave-to { opacity: 0; }

/* 오너먼트 레이스: 비워진 왼쪽 영역 전체 */
.race-area { position: absolute; top: 0; bottom: 0; left: 0; right: var(--panel-w); z-index: 20; }
.race-enter-active { transition: opacity 1s ease; }
.race-leave-active { transition: opacity 0.4s ease; }
.race-enter-from, .race-leave-to { opacity: 0; }

.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 1.2vh; }
.stats div { padding: 1.8vh; border-radius: 1.6vh; background: rgba(16, 27, 52, 0.85); text-align: center; }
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
