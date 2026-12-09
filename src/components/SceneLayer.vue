<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { parallax } from '../lib/parallax'
import type { SnowScene } from '../scene/snowScene'

const props = defineProps<{ layer: 'back' | 'front'; paused?: boolean }>()
const canvas = ref<HTMLCanvasElement>()
const failed = ref(false)
let scene: SnowScene | null = null

onMounted(async () => {
  // three.js 는 큰 라이브러리라 화면을 먼저 띄운 뒤 따로 불러온다
  const { detectLowPower, SnowScene, supportsWebGL } = await import('../scene/snowScene')
  if (!canvas.value || !supportsWebGL()) {
    failed.value = true
    return
  }
  try {
    scene = new SnowScene(canvas.value, {
      layer: props.layer,
      lowPower: detectLowPower(),
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    })
    scene.setParallax(parallax.x, parallax.y)
    scene.start()
    scene.setPaused(!!props.paused)
  } catch (e) {
    console.warn('WebGL 배경을 띄우지 못했습니다', e)
    failed.value = true
  }
})

watch(
  () => [parallax.x, parallax.y],
  ([x, y]) => {
    if (!props.paused) scene?.setParallax(x, y)
  },
)

// 멈춘 동안은 시차도 반영하지 않는다 (다시 그리지 않도록)
watch(
  () => props.paused,
  (p) => {
    if (!p) scene?.setParallax(parallax.x, parallax.y)
    scene?.setPaused(!!p)
  },
)

onBeforeUnmount(() => {
  scene?.dispose()
  scene = null
})
</script>

<template>
  <canvas v-if="!failed" ref="canvas" :class="['scene-layer', layer]" aria-hidden="true" />
  <div v-else-if="layer === 'back'" class="scene-layer back fallback" aria-hidden="true" />
</template>

<style scoped>
.scene-layer {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100lvh;
  display: block;
  pointer-events: none;
}
.back { z-index: 0; }
.front { z-index: 6; }
.fallback {
  background:
    radial-gradient(circle at 20% 15%, rgba(255, 240, 205, 0.12), transparent 30%),
    linear-gradient(#0c1713, #15251e 55%, #1c3128);
}
</style>
