<script setup lang="ts">
// 플랫 일러스트 트리 + 오너먼트. 층마다 시차를 달리 줘서 3D 배경 위에 종이 디오라마처럼 보이게 한다.
import { computed, onBeforeUnmount, ref, useId, watch, watchEffect } from 'vue'
import { won } from '../lib/format'
import { parallax } from '../lib/parallax'
import {
  buildGarlands,
  buildSlots,
  buildSparkles,
  CX,
  ornamentSize,
  STAR,
  starPoints,
  tierArt,
  TIERS,
  VIEW_H,
  VIEW_W,
} from '../lib/treeLayout'
import type { Gift, OrnamentColor } from '../lib/types'
import OrnamentArt from './OrnamentArt.vue'

const props = withDefaults(
  defineProps<{
    gifts: Gift[]
    mode?: 'main' | 'tv'
    highlightId?: string | null
    /** 별을 버튼으로 쓴다 (TV 화면의 정보 패널 토글) */
    starButton?: boolean
    /** 별 버튼이 연 패널이 열려 있는지 (닫혀 있을 때만 '눌러 보세요' 연출) */
    starActive?: boolean
    /** 트리에서 떼어 낸 오너먼트 (TV 추첨 무대에서 떨어져 나간 것). 자리는 그대로 두고 숨긴다 */
    hiddenIds?: Set<string>
  }>(),
  { mode: 'main', highlightId: null, starButton: false, starActive: false, hiddenIds: () => new Set<string>() },
)
const emit = defineEmits<{ select: [gift: Gift]; star: [] }>()

const slots = buildSlots()
const garlands = buildGarlands()
const art = TIERS.map(tierArt)
/** 아랫단부터 그려야 윗단이 위에 겹친다 */
const drawOrder = TIERS.map((_, i) => TIERS.length - 1 - i)
const sparkles = buildSparkles()
// 한 페이지에 트리가 둘 이상이어도 clipPath id 가 겹치지 않게
const uid = useId()
const sparklePath = (x: number, y: number, r: number) => {
  const k = r * 0.22
  return `M ${x} ${y - r} Q ${x + k} ${y - k} ${x + r} ${y} Q ${x + k} ${y + k} ${x} ${y + r} Q ${x - k} ${y + k} ${x - r} ${y} Q ${x - k} ${y - k} ${x} ${y - r} Z`
}
const starPts = starPoints(STAR.x, STAR.y, STAR.r)
const starInner = starPoints(STAR.x, STAR.y + 4, STAR.r * 0.55)

const TAG_TONE: Record<OrnamentColor, string> = {
  red: 'cream',
  gold: 'ivory',
  green: 'mint',
  pink: 'pink',
  cream: 'ivory',
  blue: 'mint',
}

/** 오래된 선물부터 자리를 채운다 (새로 걸어도 기존 오너먼트 위치가 바뀌지 않게) */
const placed = computed(() => {
  const asc = [...props.gifts].sort((a, b) => a.createdAt - b.createdAt)
  const n = asc.length
  const size = ornamentSize(n)
  const latest = new Set(props.gifts.slice(0, n <= 6 ? 6 : 3).map((g) => g.id))
  return asc.map((g, i) => {
    const base = slots[i % slots.length]
    // 자리를 다 쓰면 조금씩 비켜서 다시 쓴다
    const lap = Math.floor(i / slots.length)
    const x = base.x + (lap ? ((lap * 37) % 50) - 25 : 0)
    const y = base.y + (lap ? ((lap * 53) % 40) - 20 : 0)
    // 자리마다 고정된 흔들림 리듬
    const seed = (Math.sin(i * 12.9898) * 43758.5453) % 1
    return {
      gift: g,
      x,
      y,
      size,
      showTag: latest.has(g.id),
      tone: TAG_TONE[g.ornament.color] ?? 'cream',
      dur: 3.2 + Math.abs(seed) * 2.4,
      delay: -Math.abs(seed) * 4,
      flip: x > CX + 260,
    }
  })
})

/* 새로 걸린 오너먼트 표시 (첫 로딩 이후에 들어온 것만) */
const dropping = ref(new Set<string>())
let known: Set<string> | null = null
const timers: number[] = []
watch(
  () => props.gifts.map((g) => g.id),
  (ids) => {
    if (known === null) {
      known = new Set(ids)
      return
    }
    const fresh = ids.filter((id) => !known!.has(id))
    known = new Set(ids)
    if (!fresh.length) return
    const next = new Set(dropping.value)
    fresh.forEach((id) => next.add(id))
    dropping.value = next
    timers.push(
      window.setTimeout(() => {
        const after = new Set(dropping.value)
        fresh.forEach((id) => after.delete(id))
        dropping.value = after
      }, 2200),
    )
  },
  { immediate: true },
)
// 방금 내가 건 선물(highlightId)은 페이지가 새로 떠도 걸리는 연출을 보여 준다
watch(
  () => [props.highlightId, props.gifts.some((g) => g.id === props.highlightId)] as const,
  ([id, present], prev) => {
    if (!id || !present || (prev && prev[0] === id && prev[1])) return
    dropping.value = new Set([...dropping.value, id])
    timers.push(
      window.setTimeout(() => {
        const after = new Set(dropping.value)
        after.delete(id)
        dropping.value = after
      }, 2200),
    )
  },
  { immediate: true },
)
onBeforeUnmount(() => timers.forEach(clearTimeout))

const hovered = ref<string | null>(null)

/**
 * 층별 시차: 값은 루트의 CSS 변수(--px, --py)로만 넘기고 층마다 계수(--k)를 곱한다.
 * 템플릿에서 parallax 를 읽으면 TV 자동 시차 때문에 트리 전체가 매 프레임 다시 렌더링된다.
 */
const shift = (k: number) => ({ '--k': k })
const rootEl = ref<HTMLElement>()
watchEffect(() => {
  rootEl.value?.style.setProperty('--px', parallax.x.toFixed(4))
  rootEl.value?.style.setProperty('--py', parallax.y.toFixed(4))
})

const pct = (v: number, total: number) => `${(v / total) * 100}%`
</script>

<template>
  <div ref="rootEl" :class="['tree', `mode-${mode}`]" :style="{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }">
    <!-- 0. 트리 뒤 따뜻한 빛 -->
    <div class="layer glow" :style="shift(4)" />

    <!-- 1. 나무 몸통 + 3단 잎 -->
    <svg class="layer" :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" :style="shift(8)" aria-hidden="true">
      <defs>
        <linearGradient :id="`${uid}-leaf`" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#4d8f5e" />
          <stop offset="1" stop-color="#3b7550" />
        </linearGradient>
        <clipPath v-for="(a, i) in art" :id="`${uid}-t${i}`" :key="i">
          <path :d="a.outline" />
        </clipPath>
      </defs>
      <path :d="`M ${CX - 40} 996 L ${CX + 40} 996 L ${CX + 54} 1076 Q ${CX} 1066 ${CX - 54} 1076 Z`" fill="#8a5d3b" />
      <path :d="`M ${CX} 996 L ${CX + 40} 996 L ${CX + 54} 1076 Q ${CX + 28} 1070 ${CX} 1069 Z`" fill="#744b2f" />
      <g v-for="i in drawOrder" :key="i">
        <path :d="art[i].outline" :fill="`url(#${uid}-leaf)`" />
        <g :clip-path="`url(#${uid}-t${i})`">
          <!-- 윗단이 드리우는 그림자 -->
          <path v-if="i > 0" :d="art[i - 1].cast" fill="rgba(8, 26, 18, .3)" />
          <!-- 안쪽 가지층 -->
          <path v-for="(b, bi) in art[i].bands" :key="bi" :d="b" fill="rgba(10, 34, 22, .24)" />
          <path :d="art[i].snow" fill="#eef4f7" />
          <path :d="art[i].shade" fill="rgba(10, 28, 40, .26)" />
        </g>
      </g>
    </svg>

    <!-- 2. 가랜드 + 전구 + 선물상자 -->
    <svg class="layer" :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" :style="shift(13)" aria-hidden="true">
      <g v-for="(g, gi) in garlands" :key="gi">
        <path :d="g.d" fill="none" stroke="#e3c77d" stroke-width="7" stroke-linecap="round" opacity=".9" />
        <circle
          v-for="(b, bi) in g.bulbs"
          :key="bi"
          :cx="b.x"
          :cy="b.y + 9"
          r="8"
          :class="['bulb', `bulb-${(bi + gi) % 3}`]"
          :style="{ animationDelay: `${-((bi * 0.37 + gi * 0.61) % 2.4)}s` }"
        />
      </g>
      <path
        v-for="(sp, si) in sparkles"
        :key="`sp${si}`"
        class="spark"
        :d="sparklePath(sp.x, sp.y, sp.r)"
        :style="{ animationDelay: `${-((si * 0.83) % 3.6)}s` }"
      />
      <!-- 왼쪽 빨간 상자 -->
      <g transform="translate(250 975)">
        <rect width="190" height="112" rx="8" fill="#a3363f" />
        <rect x="0" width="190" height="26" rx="6" fill="#8e2c35" />
        <rect x="84" width="22" height="112" fill="#efd08a" />
        <rect y="38" width="190" height="20" fill="#efd08a" />
      </g>
      <!-- 오른쪽 황금 상자 -->
      <g transform="translate(608 988)">
        <rect width="156" height="100" rx="8" fill="#c8a56a" />
        <rect x="68" width="20" height="100" fill="#a63a43" />
        <rect y="32" width="156" height="18" fill="#a63a43" />
      </g>
      <!-- 작은 초록 상자 -->
      <g transform="translate(450 1032)">
        <rect width="92" height="56" rx="6" fill="#3f7a55" />
        <rect x="38" width="16" height="56" fill="#f4e7c5" />
      </g>
    </svg>

    <!-- 3. 오너먼트 (선물) -->
    <div class="layer ornaments" :style="shift(18)">
      <div
        v-for="(p, i) in placed"
        :key="p.gift.id"
        :data-gift-id="p.gift.id"
        :class="[
          'slot',
          {
            gone: hiddenIds.has(p.gift.id),
            drop: dropping.has(p.gift.id),
            hl: highlightId === p.gift.id,
            hover: hovered === p.gift.id,
          },
        ]"
        :style="{
          left: pct(p.x, VIEW_W),
          top: pct(p.y, VIEW_H),
          width: `max(${p.size / 10}cqw, 26px)`,
          zIndex: hovered === p.gift.id || highlightId === p.gift.id ? 50 : p.showTag ? 20 : 10,
          '--dur': `${p.dur}s`,
          '--delay': `${p.delay}s`,
          '--enter': `${Math.min(i, 40) * 35}ms`,
        }"
      >
        <button
          type="button"
          class="ornament"
          :aria-label="`${p.gift.name}, ${won(p.gift.price)}, ${p.gift.anonymous ? '익명' : p.gift.displayName}`"
          @click="emit('select', p.gift)"
          @pointerenter="hovered = p.gift.id"
          @pointerleave="hovered = null"
          @focus="hovered = p.gift.id"
          @blur="hovered = null"
        >
          <span class="string" />
          <OrnamentArt :shape="p.gift.ornament.shape" :color="p.gift.ornament.color" />
          <span v-if="p.showTag || hovered === p.gift.id || highlightId === p.gift.id" :class="['tag', p.tone, { flip: p.flip }]">
            <span class="tag-hole" />
            <strong class="tag-name">{{ p.gift.name }}</strong>
            <span class="tag-price">{{ won(p.gift.price) }}</span>
            <span class="tag-by">{{ p.gift.anonymous ? '익명' : p.gift.displayName }}</span>
          </span>
          <span v-if="dropping.has(p.gift.id)" class="burst" />
        </button>
      </div>
    </div>

    <!-- 4. 별 (가장 앞) -->
    <svg class="layer front" :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`" :style="shift(22)" aria-hidden="true">
      <defs>
        <!-- 별 뒤 빛: 블러 필터 대신 그라데이션 원 (필터는 깜빡일 때마다 다시 계산돼 무겁다) -->
        <radialGradient :id="`${uid}-star-glow`">
          <stop offset="0" stop-color="#ffe39a" stop-opacity=".9" />
          <stop offset=".45" stop-color="#ffe39a" stop-opacity=".45" />
          <stop offset="1" stop-color="#ffe39a" stop-opacity="0" />
        </radialGradient>
      </defs>
      <g :class="['star', { cta: starButton && !starActive }]">
        <circle class="star-glow" :cx="STAR.x" :cy="STAR.y" :r="STAR.r * 1.55" :fill="`url(#${uid}-star-glow)`" />
        <polygon :points="starPts" fill="#f0d27e" />
        <polygon :points="starInner" fill="#f8e3a6" opacity=".55" />
      </g>
    </svg>

    <!-- 5. 별 버튼 (TV: 정보 패널 토글) -->
    <div v-if="starButton" class="layer star-hit-layer" :style="shift(22)">
      <button
        type="button"
        :class="['star-hit', { cta: !starActive }]"
        :style="{ left: pct(STAR.x, VIEW_W), top: pct(STAR.y, VIEW_H), width: pct(STAR.r * 2.4, VIEW_W) }"
        :aria-label="starActive ? '정보 패널 닫기' : '정보 패널 열기'"
        :aria-expanded="starActive"
        @click="emit('star')"
      />
    </div>
  </div>
</template>

<style scoped>
.tree {
  position: relative;
  width: 100%;
  container-type: inline-size;
  user-select: none;
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: translate3d(calc(var(--px, 0) * var(--k, 0) * 0.1%), calc(var(--py, 0) * var(--k, 0) * 0.06%), 0);
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.3, 1);
  will-change: transform;
  overflow: visible;
}
/* TV 자동 시차는 이미 부드럽게 움직이므로 transition 을 매 프레임 다시 걸지 않는다 */
.mode-tv .layer { transition: none; }
.front { pointer-events: none; }
.glow {
  background: radial-gradient(ellipse 46% 42% at 50% 55%, rgba(255, 214, 140, 0.16), transparent 70%);
}

/* 전구 */
.bulb { animation: twinkle 2.4s ease-in-out infinite; }
.bulb-0 { fill: #ffe7a3; }
.bulb-1 { fill: #ff9f8a; }
.bulb-2 { fill: #fff6dc; }
/* filter 를 애니메이션하면 SVG 전체를 매 프레임 다시 그린다. 투명도만 바꾼다 */
@keyframes twinkle {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
.spark {
  fill: #fff6dc;
  transform-box: fill-box;
  transform-origin: center;
  animation: spark 3.6s ease-in-out infinite;
}
@keyframes spark {
  0%, 60%, 100% { opacity: 0; scale: 0.3; }
  75% { opacity: 0.95; scale: 1; }
}
.star-glow { animation: star-pulse 3.2s ease-in-out infinite; transform-origin: 50% 13.6%; }
@keyframes star-pulse {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 0.95; }
}

/* 별 버튼: 닫혀 있을 때 통통 튀며 빛 고리를 내보내 '눌러 보세요' 를 알린다 */
.star { transform-box: fill-box; transform-origin: center; transition: scale 0.3s ease; }
.star.cta { animation: star-cta 1.8s cubic-bezier(0.3, 1.4, 0.5, 1) infinite; }
.star.cta .spark {
  fill: #fff6dc;
  transform-box: fill-box;
  transform-origin: center;
  animation: spark 3.6s ease-in-out infinite;
}
@keyframes spark {
  0%, 60%, 100% { opacity: 0; scale: 0.3; }
  75% { opacity: 0.95; scale: 1; }
}
.star-glow { animation-duration: 0.9s; }
@keyframes star-cta {
  0%, 55%, 100% { scale: 1; rotate: 0deg; }
  15% { scale: 1.18; rotate: -8deg; }
  30% { scale: 0.96; rotate: 6deg; }
  42% { scale: 1.06; rotate: 0deg; }
}
.star-hit-layer { pointer-events: none; z-index: 60; }
.star-hit {
  position: absolute;
  aspect-ratio: 1;
  translate: -50% -50%;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  cursor: pointer;
  pointer-events: auto;
}
.star-hit:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; }
.star-hit.cta::before,
.star-hit.cta::after {
  content: '';
  position: absolute;
  inset: 8%;
  border-radius: 50%;
  border: 0.5cqw solid rgba(255, 227, 154, 0.85);
  box-shadow: 0 0 2cqw rgba(255, 214, 140, 0.6);
  animation: star-ring 1.8s ease-out infinite;
  pointer-events: none;
}
.star-hit.cta::after { animation-delay: 0.6s; }
@keyframes star-ring {
  0% { scale: 0.55; opacity: 0; }
  20% { opacity: 1; }
  100% { scale: 1.7; opacity: 0; }
}

/* 오너먼트 */
.ornaments { pointer-events: none; }
.slot {
  position: absolute;
  transform: translate(-50%, -6%);
  pointer-events: auto;
  animation: enter 0.6s cubic-bezier(0.3, 1.5, 0.5, 1) backwards;
  animation-delay: var(--enter);
}
@keyframes enter {
  from { opacity: 0; transform: translate(-50%, -30%) scale(0.6); }
}
.ornament {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 100 / 120;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  transform-origin: 50% 0;
  animation: sway var(--dur) ease-in-out infinite;
  animation-delay: var(--delay);
  transition: scale 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
  filter: drop-shadow(0 6px 6px rgba(0, 0, 0, 0.28));
}
.ornament:focus-visible { outline: 2px solid var(--gold); outline-offset: 4px; border-radius: 8px; }
.slot.hover .ornament,
.slot.hl .ornament {
  scale: 1.28;
  animation: swing 0.9s ease-in-out infinite alternate;
}
@keyframes sway {
  0%, 100% { rotate: -3deg; }
  50% { rotate: 3deg; }
}
@keyframes swing {
  from { rotate: -9deg; }
  to { rotate: 9deg; }
}
.string {
  position: absolute;
  left: 50%;
  top: -34%;
  height: 36%;
  width: 0.25cqw;
  min-width: 1px;
  background: rgba(233, 207, 134, 0.75);
  transform: translateX(-50%);
}

/* 추첨 무대에서 떨어져 나간 오너먼트 (날아가는 복제본이 대신 보인다) */
.slot.gone { visibility: hidden; pointer-events: none; }

/* 새로 걸리는 오너먼트: 위에서 떨어져 통통 튀며 멈춤 */
.slot.drop { animation: drop 1.5s cubic-bezier(0.2, 0.8, 0.3, 1) both; }
@keyframes drop {
  0% { transform: translate(-50%, -900%) rotate(-25deg); opacity: 0; }
  45% { transform: translate(-50%, 6%) rotate(8deg); opacity: 1; }
  62% { transform: translate(-50%, -22%) rotate(-5deg); }
  78% { transform: translate(-50%, 0%) rotate(3deg); }
  100% { transform: translate(-50%, -6%) rotate(0); }
}
.burst {
  position: absolute;
  left: 50%;
  top: 55%;
  width: 260%;
  aspect-ratio: 1;
  border-radius: 50%;
  transform: translate(-50%, -50%) scale(0.2);
  background: radial-gradient(circle, rgba(255, 230, 160, 0.85) 0 8%, transparent 9% 30%, rgba(255, 230, 160, 0.6) 31% 33%, transparent 34%);
  animation: burst 1.1s ease-out 0.65s both;
  pointer-events: none;
}
@keyframes burst {
  from { opacity: 1; transform: translate(-50%, -50%) scale(0.2); }
  to { opacity: 0; transform: translate(-50%, -50%) scale(1.25); }
}

/* 종이 태그 */
.tag {
  position: absolute;
  top: 86%;
  left: 50%;
  translate: -18% 0;
  rotate: -4deg;
  width: max-content;
  min-width: max(15cqw, 84px);
  max-width: max(30cqw, 132px);
  padding: max(1.6cqw, 9px) max(2cqw, 10px) max(1.2cqw, 7px);
  border-radius: max(1cqw, 6px);
  color: #4a3a22;
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 0.3cqw;
  box-shadow: 0.6cqw 0.9cqw 0 rgba(20, 40, 30, 0.35);
  pointer-events: none;
  animation: tag-in 0.35s ease-out both;
}
.tag.flip { translate: -82% 0; rotate: 4deg; }
@keyframes tag-in {
  from { opacity: 0; transform: translateY(-8%); }
}
.tag.cream { background: var(--tag-cream); }
.tag.ivory { background: var(--tag-ivory); }
.tag.mint { background: var(--tag-mint); }
.tag.pink { background: var(--tag-pink); }
.tag-hole {
  position: absolute;
  top: 0.6cqw;
  left: 50%;
  width: max(1.1cqw, 6px);
  height: max(1.1cqw, 6px);
  border-radius: 50%;
  background: #8a6d45;
  transform: translateX(-50%);
}
.tag-name {
  font-size: clamp(12px, 2.5cqw, 22px);
  font-weight: 800;
  line-height: 1.25;
  word-break: keep-all;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.tag-price { font-size: clamp(11px, 2.1cqw, 19px); font-weight: 600; color: #6a5434; }
.tag-by { font-size: clamp(10px, 1.6cqw, 15px); color: #8a7350; }

.mode-tv .tag-name { font-size: clamp(14px, 2.2cqw, 30px); }

@media (prefers-reduced-motion: reduce) {
  .layer { transition: none; }
  .spark { animation: none; opacity: 0.5; }
}
</style>
