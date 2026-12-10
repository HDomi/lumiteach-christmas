<script setup lang="ts">
// TV 추첨 무대: 트리의 오너먼트가 하나씩 흔들리다 떨어져 나와 오른쪽 패널로 날아가고,
// 선물 카드가 비싼 순으로 위에서부터 세워진다. 다 세우면 done.
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { byPriceDesc, giftPrice } from '../lib/draw'
import { won } from '../lib/format'
import { giftImage } from '../lib/image'
import type { RaceEntry } from '../race/raceEngine'
import type { Gift, OrnamentColor, OrnamentShape } from '../lib/types'
import GiftImage from './GiftImage.vue'
import OrnamentArt from './OrnamentArt.vue'

const props = defineProps<{
  gifts: Gift[]
  /** 바뀌면 처음부터 다시 연출 (draw/stage 의 at) */
  runKey: number
  /** 연출 없이 다 세운 상태로 (TV 를 새로 열었는데 이미 진행 중일 때) */
  instant: boolean
  /** 레이스 도착 순서: k번째로 도착한 사람이 k등 카드에 붙는다 */
  winners?: Record<number, RaceEntry>
}>()
const emit = defineEmits<{ hide: [id: string]; done: [] }>()

const order = ref<Gift[]>([])
const shown = ref(new Set<string>())
const flash = ref(new Set<string>())
const imgs = reactive<Record<string, string | null>>({})
const listEl = ref<HTMLElement>()

interface Box { x: number; y: number; w: number; h: number }
interface Flyer { key: number; gift: Gift; from: Box; to: Box }
interface Burst { key: number; x: number; y: number; size: number; kind: 'pop' | 'land' }
const flyers = ref<Flyer[]>([])
const bursts = ref<Burst[]>([])

let seq = 0
let run = 0
let timers: number[] = []
let scrollRaf = 0
const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))
const wait = (ms: number) => new Promise<void>((r) => later(ms, r))

const FLIGHT = 1900
const SPARKS = Array.from({ length: 12 }, (_, i) => ({
  a: `${i * 30 + (i % 2) * 12}deg`,
  d: `${0.7 + (i % 3) * 0.25}`,
  c: ['#ffe39a', '#fff6dc', '#ff9f8a', '#9fe0b4'][i % 4],
}))

function loadImages(list: Gift[]) {
  for (const g of list) {
    if (g.id in imgs) continue
    imgs[g.id] = g.imageUrl ?? null
    if (g.hasImage) giftImage(g.id).then((src) => (imgs[g.id] = src))
  }
}

function stop() {
  run++
  timers.forEach(clearTimeout)
  timers = []
  cancelAnimationFrame(scrollRaf)
  flyers.value = []
  bursts.value = []
}

watch(
  () => props.runKey,
  async () => {
    stop()
    const me = run
    order.value = byPriceDesc(props.gifts)
    loadImages(order.value)
    flash.value = new Set()
    if (props.instant) {
      shown.value = new Set(order.value.map((g) => g.id))
      order.value.forEach((g) => emit('hide', g.id))
      emit('done')
      return
    }
    shown.value = new Set()
    listEl.value?.scrollTo({ top: 0 })
    // 패널이 열리는 동안 기다렸다가 시작
    await wait(900)
    if (me !== run) return
    const n = order.value.length
    const gap = Math.max(280, Math.min(950, 16000 / Math.max(n, 1)))
    order.value.forEach((g, i) => later(i * gap, () => launch(g, me)))
    await wait((n - 1) * gap + FLIGHT + 700)
    if (me !== run) return
    smoothScroll(0, 1200)
    await wait(900)
    if (me === run) emit('done')
  },
  { immediate: true },
)
onBeforeUnmount(stop)

function rectOf(el: Element | null | undefined): Box | null {
  if (!el) return null
  const r = el.getBoundingClientRect()
  return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height } : null
}

function smoothScroll(top: number, ms: number) {
  const el = listEl.value
  if (!el) return
  cancelAnimationFrame(scrollRaf)
  const from = el.scrollTop
  const t0 = performance.now()
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / ms)
    el.scrollTop = from + (top - from) * (1 - Math.pow(1 - k, 3))
    if (k < 1) scrollRaf = requestAnimationFrame(step)
  }
  scrollRaf = requestAnimationFrame(step)
}

function addBurst(b: Omit<Burst, 'key'>) {
  const key = ++seq
  bursts.value.push({ ...b, key })
  later(1200, () => (bursts.value = bursts.value.filter((x) => x.key !== key)))
}

function launch(g: Gift, me: number) {
  if (me !== run) return
  const list = listEl.value
  const thumb = list?.querySelector(`[data-card="${CSS.escape(g.id)}"] .lc-thumb`)
  const card = rectOf(thumb)
  const from =
    rectOf(document.querySelector(`[data-gift-id="${CSS.escape(g.id)}"] .ornament`)) ??
    // 트리에 자리가 없으면(화면 밖) 트리 꼭대기에서 떨어진다
    { x: window.innerWidth * 0.32, y: window.innerHeight * 0.12, w: 60, h: 72 }
  emit('hide', g.id)
  addBurst({ x: from.x + from.w / 2, y: from.y + from.h * 0.45, size: from.w * 2.6, kind: 'pop' })

  if (!list || !card) {
    shown.value = new Set([...shown.value, g.id])
    return
  }
  // 카드가 패널 아래로 벗어나 있으면 비행하는 동안 스크롤해서 보이게 한다
  const lr = list.getBoundingClientRect()
  const pad = lr.height * 0.08
  let dy = 0
  if (card.y + card.h > lr.bottom - pad) dy = card.y + card.h - (lr.bottom - pad)
  else if (card.y < lr.top + pad) dy = card.y - (lr.top + pad)
  if (dy) smoothScroll(list.scrollTop + dy, FLIGHT * 0.55)
  const to = { ...card, y: card.y - dy }

  const key = ++seq
  flyers.value.push({ key, gift: g, from, to })
  nextTick(() => animateFlyer(key, me))
}

function animateFlyer(key: number, me: number) {
  const f = flyers.value.find((x) => x.key === key)
  const el = document.querySelector<HTMLElement>(`[data-flyer="${key}"]`)
  if (!f || !el) return
  const [fx, fy, fr, fs] = [el, el.firstElementChild!, el.firstElementChild!.firstElementChild!, el.firstElementChild!.firstElementChild!.firstElementChild!] as HTMLElement[]
  const dx = f.to.x + f.to.w / 2 - (f.from.x + f.from.w / 2)
  const dy = f.to.y + f.to.h / 2 - (f.from.y + f.from.h / 2)
  const drop = Math.min(window.innerHeight * 0.18, window.innerHeight - f.from.y - f.from.h - 20)
  const end = (f.to.h * 0.92) / f.from.h
  const opt = { duration: FLIGHT, fill: 'forwards' as const }
  // 가로: 떨어지는 동안은 거의 그대로, 그다음 패널 쪽으로 휙
  fx.animate(
    [
      { transform: 'translateX(0)', offset: 0 },
      { transform: `translateX(${dx * 0.04}px)`, offset: 0.4, easing: 'cubic-bezier(.55,0,.25,1)' },
      { transform: `translateX(${dx}px)`, offset: 1 },
    ],
    opt,
  )
  // 세로: 고리에서 살짝 튀어 오르고 → 중력으로 뚝 → 크게 포물선을 그리며 카드 자리로
  fy.animate(
    [
      { transform: 'translateY(0)', offset: 0 },
      { transform: 'translateY(0)', offset: 0.2, easing: 'cubic-bezier(.2,.7,.4,1)' },
      { transform: `translateY(${-window.innerHeight * 0.03}px)`, offset: 0.26, easing: 'cubic-bezier(.6,0,.9,.5)' },
      { transform: `translateY(${drop}px)`, offset: 0.42, easing: 'cubic-bezier(.3,-0.6,.4,1)' },
      { transform: `translateY(${dy}px)`, offset: 1 },
    ],
    opt,
  )
  // 고리에 매달린 채 흔들림 (위쪽 고리 기준)
  fr.animate(
    [
      { transform: 'rotate(0deg)', offset: 0 },
      { transform: 'rotate(-20deg)', offset: 0.05 },
      { transform: 'rotate(17deg)', offset: 0.1 },
      { transform: 'rotate(-13deg)', offset: 0.15 },
      { transform: 'rotate(8deg)', offset: 0.2 },
      { transform: 'rotate(0deg)', offset: 0.26 },
      { transform: 'rotate(0deg)', offset: 1 },
    ],
    opt,
  )
  // 떨어져 나온 뒤에는 빙글빙글 돌며 커졌다가 카드 썸네일 크기로
  fs.animate(
    [
      { transform: 'rotate(0deg) scale(1)', filter: 'brightness(1)', offset: 0 },
      { transform: 'rotate(0deg) scale(1.25)', filter: 'brightness(1.3)', offset: 0.24 },
      { transform: 'rotate(-160deg) scale(1.55)', filter: 'brightness(1.5)', offset: 0.42 },
      { transform: `rotate(-540deg) scale(${Math.max(end, 0.6) * 1.25})`, filter: 'brightness(1.4)', offset: 0.85 },
      { transform: `rotate(-720deg) scale(${end})`, filter: 'brightness(2)', opacity: 1, offset: 0.97 },
      { transform: `rotate(-720deg) scale(${end * 1.4})`, filter: 'brightness(3)', opacity: 0, offset: 1 },
    ],
    opt,
  ).finished.then(
    () => {
      flyers.value = flyers.value.filter((x) => x.key !== key)
      if (me !== run) return
      shown.value = new Set([...shown.value, f.gift.id])
      flash.value = new Set([...flash.value, f.gift.id])
      addBurst({ x: f.to.x + f.to.w / 2, y: f.to.y + f.to.h / 2, size: f.to.h * 2.4, kind: 'land' })
    },
    () => {},
  )
}

const rankLabel = (i: number) => `${i + 1}등`

/* 새 당첨자가 붙으면 그 카드가 보이게 스크롤 */
watch(
  () => Object.keys(props.winners ?? {}).length,
  (n, prev) => {
    if (!n || n <= (prev ?? 0)) return
    const g = order.value[n - 1]
    const list = listEl.value
    const card = g && list?.querySelector<HTMLElement>(`[data-card="${CSS.escape(g.id)}"]`)
    if (!list || !card) return
    smoothScroll(Math.max(0, card.offsetTop - list.clientHeight / 2 + card.offsetHeight / 2), 600)
  },
)
</script>

<template>
  <div class="lineup">
    <ol ref="listEl" class="list" :style="{ '--n': order.length }">
      <li
        v-for="(g, i) in order"
        :key="g.id"
        :data-card="g.id"
        :class="['lcard', { on: shown.has(g.id), flash: flash.has(g.id), top: i < 3 }, `r${Math.min(i + 1, 4)}`]"
      >
        <div class="lc-text">
          <span class="lc-rank">{{ rankLabel(i) }}<span class="lc-dot">·</span><span class="lc-price">{{ won(giftPrice(g)) }}</span></span>
          <strong class="lc-name">{{ g.name }}</strong>
        </div>
        <span v-if="winners?.[i + 1]" class="lc-winner">
          <span class="lw-orn"><OrnamentArt :shape="winners[i + 1].shape as OrnamentShape" :color="winners[i + 1].color as OrnamentColor" /></span>
          <span class="lw-name">{{ winners[i + 1].name }}</span>
        </span>
        <GiftImage :src="imgs[g.id] ?? null" :gift="g" class="lc-thumb" />
      </li>
    </ol>

    <Teleport to="body">
      <div class="fly-layer" aria-hidden="true">
        <div
          v-for="f in flyers"
          :key="f.key"
          :data-flyer="f.key"
          class="fx"
          :style="{ left: `${f.from.x}px`, top: `${f.from.y}px`, width: `${f.from.w}px`, height: `${f.from.h}px` }"
        >
          <div class="fy">
            <div class="fr">
              <div class="fs"><OrnamentArt :shape="f.gift.ornament.shape" :color="f.gift.ornament.color" /></div>
            </div>
          </div>
        </div>
        <div
          v-for="b in bursts"
          :key="b.key"
          :class="['burst', b.kind]"
          :style="{ left: `${b.x}px`, top: `${b.y}px`, width: `${b.size}px`, height: `${b.size}px`, '--r': `${b.size / 2}px` }"
        >
          <span class="ring" />
          <i v-for="(s, si) in SPARKS" :key="si" :style="{ '--a': s.a, '--d': s.d, background: s.c }" />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.lineup { height: 100%; display: flex; flex-direction: column; }
.list {
  /* 카드가 적으면 화면을 나눠 크게, 많으면 최소 높이로 두고 스크롤 */
  --card-h: clamp(8vh, calc((100dvh - 8vh) / var(--n) - 1.2vh), 13vh);
  list-style: none;
  margin: 0;
  padding: 4vh 2vw;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-width: none;
  display: flex;
  flex-direction: column;
  gap: 1.2vh;
}
.list::-webkit-scrollbar { display: none; }
.lcard {
  position: relative;
  flex: none;
  height: var(--card-h);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.6vh;
  padding: 1vh 1vh 1vh 2vh;
  border-radius: 1.6vh;
  background: linear-gradient(100deg, rgba(22, 36, 68, 0.95), rgba(14, 24, 48, 0.92));
  border: 1px solid rgba(233, 207, 134, 0.18);
  box-shadow: 0 1vh 3vh rgba(0, 0, 0, 0.35);
  overflow: hidden;
  /* 숨긴 동안에도 자리 · 크기는 그대로 둔다 (날아갈 목표 위치를 재야 해서 transform 은 쓰지 않는다) */
  opacity: 0;
}
.lcard.on { animation: card-in 0.75s cubic-bezier(0.25, 1.5, 0.45, 1) forwards; }
@keyframes card-in {
  0% { opacity: 0; transform: translateX(18%) scale(0.85); }
  60% { opacity: 1; }
  100% { opacity: 1; transform: none; }
}
/* 오너먼트가 꽂히는 순간 금빛이 훑고 지나간다 */
.lcard.flash::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, rgba(255, 236, 170, 0.55) 45%, rgba(255, 255, 255, 0.8) 50%, transparent 70%);
  transform: translateX(-110%);
  animation: sweep 0.9s ease-out 0.05s forwards;
  pointer-events: none;
}
@keyframes sweep { to { transform: translateX(110%); } }
.lc-text { min-width: 0; display: flex; flex-direction: column; gap: 0.5vh; }
.lc-rank { font-size: clamp(12px, 1.9vh, 22px); font-weight: 800; letter-spacing: 0.04em; color: var(--text-dim); }
.lc-dot { margin: 0 0.45em; opacity: 0.7; }
.lc-price { color: #f5e2a0; font-weight: 700; letter-spacing: 0; }
.lc-name {
  font-size: clamp(14px, 2.5vh, 30px);
  font-weight: 800;
  color: var(--cream);
  line-height: 1.25;
  /* 카드 높이가 정해져 있어 한 줄로 자르고 말줄임 (당첨자 칩이 붙어도 넘치지 않게) */
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lc-text { flex: 1; }
.lc-winner {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.8vh;
  max-width: 45%;
  padding: 0.6vh 1.4vh 0.6vh 0.8vh;
  border-radius: 999px;
  background: linear-gradient(100deg, #f2d27a, #e9b84f);
  color: #3a2a0c;
  box-shadow: 0 0 2.4vh rgba(255, 214, 120, 0.55);
  animation: win-pop 0.6s cubic-bezier(0.25, 1.6, 0.45, 1) both;
}
@keyframes win-pop {
  from { opacity: 0; transform: scale(0.3) rotate(-8deg); }
}
.lw-orn { width: 2.6vh; flex: none; }
.lw-name { font-size: clamp(13px, 2.1vh, 26px); font-weight: 900; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lc-thumb { flex: none; height: 100%; aspect-ratio: 1; width: auto; border-radius: 1.1vh; }
.top { border-color: rgba(233, 207, 134, 0.45); }
.r1 { background: linear-gradient(100deg, rgba(92, 70, 20, 0.95), rgba(40, 32, 18, 0.94)); box-shadow: 0 0 3vh rgba(255, 210, 110, 0.25), 0 1vh 3vh rgba(0, 0, 0, 0.35); }
.r1 .lc-rank { color: #ffd76a; font-size: clamp(14px, 2.4vh, 28px); }
.r2 .lc-rank { color: #dfe7f2; }
.r3 .lc-rank { color: #e6a875; }

/* 날아가는 오너먼트 (body 로 옮겨 그린다) */
.fly-layer { position: fixed; inset: 0; z-index: 80; pointer-events: none; }
.fx { position: absolute; will-change: transform; }
.fy, .fr, .fs { width: 100%; height: 100%; will-change: transform; }
.fr { transform-origin: 50% 4%; }
.fs { transform-origin: 50% 55%; filter: drop-shadow(0 0 1.2vh rgba(255, 220, 140, 0.9)); }

.burst { position: absolute; translate: -50% -50%; }
.ring {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 0.4vh solid rgba(255, 230, 160, 0.9);
  box-shadow: 0 0 2vh rgba(255, 214, 140, 0.8), inset 0 0 2vh rgba(255, 214, 140, 0.5);
  animation: ring 0.75s ease-out forwards;
}
.land .ring { border-color: rgba(255, 255, 255, 0.95); }
@keyframes ring {
  from { transform: scale(0.15); opacity: 1; }
  to { transform: scale(1); opacity: 0; }
}
.burst i {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0.9vh;
  height: 0.9vh;
  margin: -0.45vh;
  border-radius: 50%;
  box-shadow: 0 0 1vh currentColor;
  animation: spark 0.9s cubic-bezier(0.1, 0.8, 0.3, 1) forwards;
}
@keyframes spark {
  from { transform: rotate(var(--a)) translateX(0) scale(1.4); opacity: 1; }
  to { transform: rotate(var(--a)) translateX(calc(var(--d) * var(--r))) scale(0); opacity: 0; }
}
</style>
