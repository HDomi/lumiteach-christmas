<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppHeader from './components/AppHeader.vue'
import SceneLayer from './components/SceneLayer.vue'
import ToastHost from './components/ToastHost.vue'
import { startParallax } from './lib/parallax'
import { startSession } from './lib/session'

const route = useRoute()
const bare = computed(() => !!route.meta.bare)
const treePage = computed(() => route.name === 'main' || route.name === 'tv')

onMounted(() => {
  startSession()
  startParallax()
})
</script>

<template>
  <SceneLayer layer="back" />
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
</style>
