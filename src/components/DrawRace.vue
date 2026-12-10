<script setup lang="ts">
// 오너먼트 레이스: 참여자 오너먼트가 크리스마스 장애물 코스를 굴러 내려온다. 도착 순서대로 finish.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { Marble, RaceEngine, RaceEntry } from '../race/raceEngine'
import type { RaceRenderer } from '../race/raceRenderer'
import type { Gift, OrnamentColor, OrnamentShape } from '../lib/types'
import OrnamentArt from './OrnamentArt.vue'

const props = defineProps<{ gifts: Gift[] }>()
const emit = defineEmits<{ finish: [rank: number, entry: RaceEntry]; done: [] }>()

/* 참가자: 트리에 걸린 소원 하나 = 한 사람. 이름이 겹치면(익명 등) 번호를 붙인다 */
const entries = computed<RaceEntry[]>(() => {
  const seen = new Map<string, number>()
  return props.gifts.map((g) => {
    const base = g.anonymous || !g.displayName ? '익명' : g.displayName
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return { id: g.id, name: base === '익명' ? `익명 ${n}` : base, shape: g.ornament.shape, color: g.ornament.color }
  })
})
const kinds = computed(() => [...new Set(entries.value.map((e) => `${e.shape}-${e.color}`))])

const canvas = ref<HTMLCanvasElement>()
const spriteRoot = ref<HTMLElement>()
const countdown = ref<string | null>(null)
const ranks = ref<{ rank: number; entry: RaceEntry }[]>([])
const remaining = ref(0)
/** 화면 표시: 수동 시점 · 출구 확대 · 슬로모션 */
const manual = ref(false)
const exitFocus = ref(false)
const slow = ref(false)
/** 위쪽 가운데 한마디 (선두 교체 · 간발의 차). key 가 바뀌면 다시 튀어나온다 */
const callout = ref<{ key: number; text: string } | null>(null)
let calloutKey = 0
let calloutTimer = 0
function shout(text: string) {
  callout.value = { key: ++calloutKey, text }
  clearTimeout(calloutTimer)
  calloutTimer = window.setTimeout(() => (callout.value = null), 1800)
}

let engine: RaceEngine | null = null
let renderer: RaceRenderer | null = null
let raf = 0
let alive = true
let doneAt = 0
const timers: number[] = []
const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms))

/** 오너먼트 SVG 를 작은 캔버스로 한 번 구워 둔다 (매 프레임 SVG 를 그리지 않게) */
async function bakeSprites() {
  await nextTick()
  const out = new Map<string, HTMLCanvasElement>()
  const ser = new XMLSerializer()
  await Promise.all(
    [...(spriteRoot.value?.querySelectorAll<SVGSVGElement>('svg[data-k]') ?? [])].map(async (svg) => {
      const clone = svg.cloneNode(true) as SVGSVGElement
      clone.setAttribute('width', '200')
      clone.setAttribute('height', '240')
      const url = URL.createObjectURL(new Blob([ser.serializeToString(clone)], { type: 'image/svg+xml' }))
      const img = new Image()
      img.src = url
      await img.decode().catch(() => {})
      const c = document.createElement('canvas')
      // 화면에서 오너먼트는 지름 40~80 기기 픽셀: 200x240 이면 충분
      c.width = 200
      c.height = 240
      c.getContext('2d')!.drawImage(img, 0, 0, 200, 240)
      URL.revokeObjectURL(url)
      out.set(svg.dataset.k!, c)
    }),
  )
  return out
}

let running = false
function loop(t0: number) {
  if (running) return
  running = true
  let last = t0
  const frame = (t: number) => {
    if (!alive || !engine || !renderer) return (running = false)
    const dt = Math.min((t - last) / 1000, 0.05)
    last = t
    // 첫 도착 직전(선두가 도착선 4m 앞)에는 잠깐 느리게
    engine.timeScale = engine.started && !engine.finished.length && engine.leaderY() > GOAL_Y_NEAR ? 0.4 : 1
    engine.update(dt)
    watchRace()
    renderer.render(dt)
    if (manual.value !== renderer.manual) manual.value = renderer.manual
    if (exitFocus.value !== renderer.exitFocus) exitFocus.value = renderer.exitFocus
    const isSlow = engine.timeScale < 1
    if (slow.value !== isSlow) slow.value = isSlow
    // 다 도착하고 3초 뒤 멈춘다 (마지막 장면 유지). 시점을 조작하는 동안은 계속 그린다
    if (!engine.remaining && !doneAt) doneAt = t
    if (doneAt && t - doneAt > 3000 && !renderer.manual) return (running = false)
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
}

/** 선두가 바뀌면 위쪽에 알린다. 첫 도착 전까지, 출발 직후 뭉쳐 있을 땐 빼고,
 *  비슷한 높이에서 깜빡이지 않게 2초에 한 번까지 */
let leaderId = ''
let leaderAt = -9
function watchRace() {
  const e = engine
  if (!e?.started || e.finished.length) return
  const lead = e.standings()[0]
  if (!lead || lead.entry.id === leaderId || e.time - leaderAt < 2) return
  if (leaderId && e.time > 5) shout(`선두 교체! ${lead.entry.name}`)
  leaderId = lead.entry.id
  leaderAt = e.time
}

let ro: ResizeObserver | null = null
let GOAL_Y_NEAR = Infinity

/* 시점 조작: 끌어서 이동, 휠(트랙패드)로 이동 · ⌘/Ctrl+휠로 확대, 미니맵 클릭, 두 번 클릭하면 자동 시점 */
let drag: { id: number; x: number; y: number } | null = null
function localXY(e: PointerEvent | WheelEvent | MouseEvent) {
  const r = canvas.value!.getBoundingClientRect()
  return [e.clientX - r.left, e.clientY - r.top] as const
}
/** 멈춘 뒤에도 시점을 조작하면 다시 그리기 시작 */
const kick = () => renderer && loop(performance.now())
function onPointerDown(e: PointerEvent) {
  if (!renderer) return
  kick()
  const [x, y] = localXY(e)
  if (renderer.jumpFromMinimap(x, y)) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  canvas.value?.setPointerCapture(e.pointerId)
}
function onPointerMove(e: PointerEvent) {
  if (!drag || drag.id !== e.pointerId || !renderer) return
  if (e.buttons === 0) return (drag = null)
  renderer.panBy(e.clientX - drag.x, e.clientY - drag.y)
  drag.x = e.clientX
  drag.y = e.clientY
}
function onPointerUp(e: PointerEvent) {
  if (drag?.id === e.pointerId) drag = null
}
function onWheel(e: WheelEvent) {
  if (!renderer) return
  e.preventDefault()
  kick()
  const [x, y] = localXY(e)
  if (e.ctrlKey || e.metaKey) renderer.zoomAt(Math.exp(-e.deltaY * 0.01), x, y)
  else renderer.panBy(-e.deltaX, -e.deltaY)
}
function resumeAuto() {
  kick()
  renderer?.resumeAuto()
  manual.value = false
}

onMounted(async () => {
  const [{ RaceEngine, GOAL_Y }, { RaceRenderer }, sprites] = await Promise.all([import('../race/raceEngine'), import('../race/raceRenderer'), bakeSprites()])
  if (!alive || !canvas.value) return
  GOAL_Y_NEAR = GOAL_Y - 4
  engine = new RaceEngine(entries.value)
  remaining.value = engine.remaining
  engine.onFinish = (m: Marble) => {
    ranks.value = [...ranks.value, { rank: m.rank, entry: m.entry }]
    remaining.value = engine!.remaining
    // 상위권이 0.2초 안에 줄줄이 들어오면
    const prev = engine!.finished[m.rank - 2]
    if (prev && m.rank <= 3 && m.finishedAt - prev.finishedAt < 0.2) shout(`간발의 차! ${prev.entry.name} vs ${m.entry.name}`)
    emit('finish', m.rank, m.entry)
    if (!engine!.remaining) later(1500, () => emit('done'))
  }
  renderer = new RaceRenderer(canvas.value, engine, sprites)
  ro = new ResizeObserver(() => renderer?.resize())
  ro.observe(canvas.value)
  loop(performance.now())
  // 카운트다운 후 출발
  ;['3', '2', '1', '출발!'].forEach((s, i) => later(600 + i * 800, () => (countdown.value = s)))
  later(600 + 3 * 800, () => engine?.start())
  later(600 + 4 * 800, () => (countdown.value = null))
})
onBeforeUnmount(() => {
  alive = false
  cancelAnimationFrame(raf)
  timers.forEach(clearTimeout)
  clearTimeout(calloutTimer)
  ro?.disconnect()
})

const shapeOf = (e: RaceEntry) => e.shape as OrnamentShape
const colorOf = (e: RaceEntry) => e.color as OrnamentColor
</script>

<template>
  <div class="race">
    <canvas
      ref="canvas"
      :class="['race-canvas', { dragging: manual }]"
      aria-label="오너먼트 레이스 (끌어서 둘러보기)"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
      @dblclick="resumeAuto"
    />

    <div class="hud">
      <Transition name="chip"><span v-if="slow" class="chip slow">슬로모션</span></Transition>
      <Transition name="chip"><span v-if="exitFocus && !manual" class="chip">출구 확대</span></Transition>
      <Transition name="chip">
        <button v-if="manual" type="button" class="chip btn-auto" @click="resumeAuto">자동 시점으로</button>
      </Transition>
      <span v-if="!manual" class="hint">끌어서 둘러보기 · ⌘/Ctrl+휠 확대 · 미니맵 클릭</span>
    </div>

    <div class="board">
      <p class="board-title">도착 순서</p>
      <TransitionGroup tag="ol" name="rank" class="board-list">
        <li v-for="r in ranks" :key="r.entry.id">
          <span class="b-rank">{{ r.rank }}</span>
          <span class="b-orn"><OrnamentArt :shape="shapeOf(r.entry)" :color="colorOf(r.entry)" /></span>
          <span class="b-name">{{ r.entry.name }}</span>
        </li>
      </TransitionGroup>
      <p v-if="remaining" class="board-left">달리는 중 {{ remaining }}명</p>
    </div>

    <Transition name="callout">
      <div v-if="callout" :key="callout.key" class="callout">{{ callout.text }}</div>
    </Transition>

    <Transition name="count">
      <div v-if="countdown" :key="countdown" class="count">{{ countdown }}</div>
    </Transition>

    <!-- 스프라이트 원본 (화면 밖) -->
    <div ref="spriteRoot" class="sprite-src" aria-hidden="true">
      <OrnamentArt v-for="k in kinds" :key="k" :data-k="k" :shape="k.split('-')[0] as OrnamentShape" :color="k.split('-')[1] as OrnamentColor" />
    </div>
  </div>
</template>

<style scoped>
.race { position: absolute; inset: 0; overflow: hidden; }
.race-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
.race-canvas:active { cursor: grabbing; }
.hud {
  position: absolute;
  left: 50%;
  bottom: 2.4vh;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 1vh;
  pointer-events: none;
}
.chip {
  padding: 0.7vh 1.6vh;
  border-radius: 999px;
  background: rgba(16, 27, 52, 0.9);
  border: 1px solid rgba(233, 207, 134, 0.45);
  color: var(--gold);
  font-size: 1.7vh;
  font-weight: 800;
  white-space: nowrap;
}
.chip.slow { color: #a0d2ff; border-color: rgba(160, 210, 255, 0.5); }
.btn-auto { pointer-events: auto; cursor: pointer; font: inherit; font-size: 1.7vh; font-weight: 800; }
.hint { font-size: 1.4vh; color: var(--text-dim); opacity: 0.7; white-space: nowrap; }
.chip-enter-active, .chip-leave-active { transition: opacity 0.3s, transform 0.3s; }
.chip-enter-from, .chip-leave-to { opacity: 0; transform: translateY(40%); }
.board {
  position: absolute;
  right: 2.4vh;
  top: 3vh;
  bottom: 3vh;
  width: min(30vh, 22%);
  display: flex;
  flex-direction: column;
  gap: 1vh;
  pointer-events: none;
}
.board-title { margin: 0; font-size: 2vh; font-weight: 800; color: var(--gold); }
.board-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6vh;
  overflow: hidden;
  min-height: 0;
}
.board-list li {
  display: flex;
  align-items: center;
  gap: 1vh;
  padding: 0.6vh 1.2vh;
  border-radius: 1vh;
  background: rgba(16, 27, 52, 0.85);
  font-size: 1.8vh;
}
.b-rank { min-width: 2.2em; font-weight: 800; color: var(--gold); }
.b-orn { width: 2.4vh; flex: none; }
.b-name { font-weight: 700; color: var(--cream); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.board-left { margin: 0; font-size: 1.6vh; color: var(--text-dim); }
.rank-enter-active { transition: all 0.45s cubic-bezier(0.3, 1.4, 0.5, 1); }
.rank-enter-from { opacity: 0; transform: translateX(30%); }
.count {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 22vh;
  font-weight: 900;
  color: #fff1cf;
  text-shadow: 0 0 4vh rgba(255, 210, 120, 0.8);
  pointer-events: none;
}
.count-enter-active { animation: count-in 0.7s cubic-bezier(0.2, 1.4, 0.4, 1) both; }
.count-leave-active { transition: opacity 0.2s; }
.count-leave-to { opacity: 0; }
@keyframes count-in {
  from { opacity: 0; transform: scale(2.2); }
}
.callout {
  position: absolute;
  top: 4vh;
  left: 50%;
  transform: translateX(-50%);
  padding: 1vh 2.6vh;
  border-radius: 999px;
  background: rgba(16, 27, 52, 0.92);
  border: 1px solid rgba(233, 207, 134, 0.6);
  box-shadow: 0 0 3vh rgba(255, 210, 120, 0.35);
  color: #ffe39a;
  font-size: 3vh;
  font-weight: 900;
  white-space: nowrap;
  pointer-events: none;
}
.callout-enter-active { animation: callout-in 0.5s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
.callout-leave-active { transition: opacity 0.3s; }
.callout-leave-to { opacity: 0; }
@keyframes callout-in {
  from { opacity: 0; transform: translateX(-50%) scale(1.8); }
}
.sprite-src { position: absolute; left: -9999px; top: 0; width: 100px; height: 120px; overflow: hidden; }
</style>
