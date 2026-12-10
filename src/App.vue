<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'
import SceneLayer from './components/SceneLayer.vue'
import ToastHost from './components/ToastHost.vue'
import { startParallax } from './lib/parallax'
import { startSession } from './lib/session'

const route = useRoute()
/** 헤더 숨김: TV 화면, 그리고 초대 링크(/join/:code)로 들어온 참여 화면 */
const bare = computed(() => !!route.meta.bare || (route.name === 'join' && !!route.params.code))
const treePage = computed(() => route.name === 'main' || route.name === 'tv')
/** 관리자 화면에서는 배경을 한 장으로 멈춰 표 작업 중 GPU 를 쓰지 않게 한다 */
const sceneStill = computed(() => route.name === 'admin')

onMounted(() => {
  startSession()
  startParallax()
})
</script>

<template>
  <SceneLayer layer="back" :paused="sceneStill" />
  <Transition name="dim">
    <div v-if="sceneStill" class="admin-dim" aria-hidden="true" />
  </Transition>
  <AppHeader v-if="!bare" />
  <RouterView v-slot="{ Component }">
    <Transition name="page" mode="out-in">
      <component :is="Component" />
    </Transition>
  </RouterView>
  <SceneLayer v-if="treePage" layer="front" />
  <ToastHost />
</template>

<style>
.page-enter-active,
.page-leave-active { transition: opacity 0.22s ease, transform 0.22s ease; }
.page-enter-from { opacity: 0; transform: translateY(8px); }
.page-leave-to { opacity: 0; }

/* 관리자 화면: 멈춘 배경 위에 어두운 막을 깔아 표 · 글자가 잘 보이게 (배경 z0 < 막 z1 < 화면 z2) */
.admin-dim {
  position: fixed;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: rgba(3, 7, 18, 0.62);
}
.dim-enter-active,
.dim-leave-active { transition: opacity 0.22s ease; }
.dim-enter-from,
.dim-leave-to { opacity: 0; }
</style>
