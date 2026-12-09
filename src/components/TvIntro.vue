<script setup lang="ts">
// TV 첫 진입 인트로: 검은 화면 → 영상이 서서히 나타나 재생 → 가운데부터 원이 퍼지며 영상이 걷히고 TV 트리가 드러난다.
// 걷히는 원의 가장자리에 금빛 반짝이를 뿌려 '샤라락' 느낌을 낸다. 소리는 없다.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{
  /** TV 링크 확인이 끝나 화면을 보여 줘도 될 때 true */
  ready: boolean
  /** 다시 재생일 때 검은 화면으로 갑자기 끊기지 않게 서서히 덮는다 */
  fadeIn?: boolean
}>()
const emit = defineEmits<{ done: [] }>()

const src = `${import.meta.env.BASE_URL}intro/tv-intro.mp4`
/** 처음 검은 화면으로 머무는 시간 */
const BLACK_MS = 700
/** 영상 끝나기 이만큼 전부터 걷기 시작 (마지막 트리 장면에서 멈춘 느낌이 없게) */
const REVEAL_LEAD_S = 1.2
/** 원이 화면 끝까지 퍼지는 시간 */
const REVEAL_MS = 2200
/** 영상을 못 불러오면 이 시간 뒤 그냥 걷는다 */
const LOAD_TIMEOUT_MS = 10000

const phase = ref<'black' | 'play' | 'reveal'>('black')
const video = ref<HTMLVideoElement>()
const clip = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()

const mountedAt = performance.now()
let canPlay = false
let startTimer = 0
let loadTimer = 0
let raf = 0

function tryStart() {
  if (phase.value !== 'black' || !props.ready || !canPlay) return
  window.clearTimeout(startTimer)
  startTimer = window.setTimeout(async () => {
    if (phase.value !== 'black') return
    phase.value = 'play'
    try {
      await video.value?.play()
    } catch {
      startReveal()
    }
  }, Math.max(0, BLACK_MS - (performance.now() - mountedAt)))
}

function onCanPlay() {
  canPlay = true
  tryStart()
}
function onTimeUpdate() {
  const v = video.value
  if (phase.value === 'play' && v && v.duration && v.duration - v.currentTime <= REVEAL_LEAD_S) startReveal()
}

watch(
  () => props.ready,
  (r) => {
    if (!r) return
    tryStart()
    loadTimer = window.setTimeout(() => phase.value === 'black' && startReveal(), LOAD_TIMEOUT_MS)
  },
  { immediate: true },
)

/* ---------- 가운데부터 걷히기 + 반짝이 ---------- */
type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; star: boolean; tw: number }
const COLORS = ['#fff7dc', '#ffe08a', '#ffd25e', '#ffffff', '#ffeeb8']
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

function startReveal() {
  if (phase.value === 'reveal') return
  window.clearTimeout(loadTimer)
  phase.value = 'reveal'

  const cv = canvas.value
  const el = clip.value
  if (!cv || !el) return emit('done')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  cv.width = w * dpr
  cv.height = h * dpr
  const ctx = cv.getContext('2d')
  const cx = w / 2
  const cy = h / 2
  const feather = Math.max(w, h) * 0.16
  const maxR = Math.hypot(w, h) / 2 + feather
  el.style.setProperty('--feather', `${feather}px`)

  const sparks: Spark[] = []
  const t0 = performance.now()
  let last = t0

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const p = Math.min(1, (now - t0) / REVEAL_MS)
    const r = ease(p) * maxR
    el.style.setProperty('--hole', `${r}px`)

    // 퍼지는 동안 원 가장자리(영상이 녹아드는 띠)에 반짝이를 뿌린다
    if (p < 1) {
      const n = Math.min(46, 6 + r * 0.06)
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const rr = Math.max(0, r - feather * Math.random() * 0.7)
        const out = 30 + Math.random() * 120
        const side = (Math.random() - 0.5) * 60
        sparks.push({
          x: cx + Math.cos(a) * rr,
          y: cy + Math.sin(a) * rr,
          vx: Math.cos(a) * out - Math.sin(a) * side,
          vy: Math.sin(a) * out + Math.cos(a) * side - 10,
          age: 0,
          life: 0.5 + Math.random() * 0.8,
          size: 0.8 + Math.random() * 2.4,
          color: COLORS[(Math.random() * COLORS.length) | 0],
          star: Math.random() < 0.22,
          tw: Math.random() * Math.PI * 2,
        })
      }
    }

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        s.age += dt
        if (s.age >= s.life) {
          sparks.splice(i, 1)
          continue
        }
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.vx *= 0.97
        s.vy = s.vy * 0.97 + 14 * dt
        const k = s.age / s.life
        const alpha = Math.sin(Math.PI * k) * (0.65 + 0.35 * Math.sin(s.tw + s.age * 22))
        ctx.globalAlpha = alpha
        ctx.fillStyle = s.color
        ctx.strokeStyle = s.color
        if (s.star) {
          const L = s.size * 4.5
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(s.x - L, s.y)
          ctx.lineTo(s.x + L, s.y)
          ctx.moveTo(s.x, s.y - L)
          ctx.lineTo(s.x, s.y + L)
          ctx.stroke()
        }
        ctx.globalAlpha = alpha * 0.25
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size * 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = alpha
        ctx.beginPath()
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    if (p < 1 || sparks.length) raf = requestAnimationFrame(frame)
    else emit('done')
  }
  raf = requestAnimationFrame(frame)
}

onMounted(() => video.value?.load())
onBeforeUnmount(() => {
  window.clearTimeout(startTimer)
  window.clearTimeout(loadTimer)
  cancelAnimationFrame(raf)
})
</script>

<template>
  <Teleport to="body">
    <div :class="['intro', { 'fade-in': fadeIn }]" aria-hidden="true">
      <div ref="clip" :class="['clip', { open: phase === 'reveal' }]">
        <video
          ref="video"
          :class="{ on: phase !== 'black' }"
          :src="src"
          muted
          playsinline
          preload="auto"
          disablepictureinpicture
          @canplay="onCanPlay"
          @timeupdate="onTimeUpdate"
          @ended="startReveal"
          @error="startReveal"
        />
      </div>
      <canvas ref="canvas" class="sparks" />
    </div>
  </Teleport>
</template>

<style scoped>
/* 앞쪽 눈 레이어(z 6) · 추첨 연출(z 60) 보다 위 */
.intro { position: fixed; inset: 0; z-index: 90; pointer-events: none; cursor: none; }
.fade-in { animation: intro-in 0.6s ease both; }
@keyframes intro-in { from { opacity: 0; } }
.clip { position: absolute; inset: 0; background: #000; }
/* 가운데에 구멍을 내고 --hole 반지름으로 키운다. --feather 만큼 가장자리를 부드럽게 */
.clip.open {
  --hole: 0px;
  --feather: 15vmax;
  -webkit-mask-image: radial-gradient(circle at 50% 50%, transparent calc(var(--hole) - var(--feather)), #000 var(--hole));
  mask-image: radial-gradient(circle at 50% 50%, transparent calc(var(--hole) - var(--feather)), #000 var(--hole));
}
video { width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 1.4s ease; }
video.on { opacity: 1; }
.sparks { position: absolute; inset: 0; width: 100%; height: 100%; }
</style>
