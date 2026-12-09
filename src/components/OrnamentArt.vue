<script setup lang="ts">
// 오너먼트 그림 (트리 · 고르기 · 상세 팝업에서 같이 쓴다). viewBox 0 0 100 120, 고리는 (50, 4)
import { computed, useId } from 'vue'
import { starPoints } from '../lib/treeLayout'
import type { OrnamentColor, OrnamentShape } from '../lib/types'

const props = defineProps<{ shape: OrnamentShape; color: OrnamentColor }>()
const uid = useId()
const gid = `og-${uid}`
const hid = `oh-${uid}`

const PALETTE: Record<OrnamentColor, [string, string, string]> = {
  // [밝은 면, 어두운 면, 리본/포인트]
  red: ['#d2525b', '#8e2932', '#f0cf7e'],
  gold: ['#f2d27a', '#b48a33', '#a63a43'],
  green: ['#5fae78', '#2b6143', '#f0cf7e'],
  pink: ['#f2b5c1', '#bd6f82', '#fff1d6'],
  cream: ['#fbefd2', '#cdb68a', '#a63a43'],
  blue: ['#86b3e6', '#3a5f97', '#f4e7c5'],
}
const c = computed(() => PALETTE[props.color])
const star = starPoints(50, 64, 46, 0.48)
</script>

<template>
  <svg viewBox="0 0 100 120" class="ornament-art" aria-hidden="true">
    <defs>
      <radialGradient :id="gid" cx="35%" cy="35%" r="75%">
        <stop offset="0%" :stop-color="c[0]" />
        <stop offset="100%" :stop-color="c[1]" />
      </radialGradient>
      <radialGradient :id="hid" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff" stop-opacity=".85" />
        <stop offset="100%" stop-color="#fff" stop-opacity="0" />
      </radialGradient>
    </defs>

    <!-- 고리 + 캡 -->
    <circle cx="50" cy="6" r="4.5" fill="none" stroke="#c9a65a" stroke-width="2.4" />
    <rect v-if="shape !== 'star' && shape !== 'gift'" x="41" y="10" width="18" height="11" rx="2.5" fill="#d9b867" />

    <template v-if="shape === 'ball'">
      <circle cx="50" cy="64" r="42" :fill="`url(#${gid})`" />
      <path d="M 12 58 Q 50 72 88 58" fill="none" :stroke="c[2]" stroke-width="4" stroke-opacity=".75" />
      <ellipse cx="36" cy="46" rx="11" ry="8" :fill="`url(#${hid})`" />
    </template>

    <template v-else-if="shape === 'bell'">
      <path
        d="M 50 18 C 28 18 24 40 22 62 C 20 80 12 88 10 96 L 90 96 C 88 88 80 80 78 62 C 76 40 72 18 50 18 Z"
        :fill="`url(#${gid})`"
      />
      <rect x="8" y="94" width="84" height="8" rx="4" :fill="c[1]" />
      <circle cx="50" cy="106" r="8" :fill="c[2]" />
      <ellipse cx="38" cy="42" rx="7" ry="11" :fill="`url(#${hid})`" />
    </template>

    <template v-else-if="shape === 'star'">
      <line x1="50" y1="10" x2="50" y2="20" stroke="#c9a65a" stroke-width="2.4" />
      <polygon :points="star" :fill="`url(#${gid})`" stroke-linejoin="round" :stroke="c[1]" stroke-width="2" />
      <circle cx="40" cy="52" r="7" :fill="`url(#${hid})`" />
    </template>

    <template v-else-if="shape === 'gift'">
      <line x1="50" y1="10" x2="50" y2="26" stroke="#c9a65a" stroke-width="2.4" />
      <path d="M 50 34 C 34 18 22 30 34 36 Z M 50 34 C 66 18 78 30 66 36 Z" :fill="c[2]" />
      <rect x="14" y="36" width="72" height="16" rx="3" :fill="c[1]" />
      <rect x="18" y="50" width="64" height="58" rx="3" :fill="`url(#${gid})`" />
      <rect x="44" y="36" width="12" height="72" :fill="c[2]" />
      <rect x="22" y="56" width="14" height="10" rx="3" :fill="`url(#${hid})`" />
    </template>

    <template v-else>
      <path d="M 50 18 C 62 40 86 58 86 80 C 86 100 70 114 50 114 C 30 114 14 100 14 80 C 14 58 38 40 50 18 Z" :fill="`url(#${gid})`" />
      <path d="M 24 84 Q 50 96 76 84" fill="none" :stroke="c[2]" stroke-width="3.5" stroke-opacity=".8" />
      <ellipse cx="36" cy="70" rx="7" ry="11" :fill="`url(#${hid})`" />
    </template>
  </svg>
</template>

<style scoped>
.ornament-art { width: 100%; height: 100%; display: block; overflow: visible; }
</style>
