<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useModalEsc } from '../lib/modal'

withDefaults(defineProps<{ title: string; width?: number }>(), { width: 560 })
const emit = defineEmits<{ close: [] }>()
const closeBtn = ref<HTMLButtonElement>()

useModalEsc(() => emit('close'))
onMounted(() => closeBtn.value?.focus())
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="title" :style="{ width: `min(100%, ${width}px)` }">
        <header class="head">
          <h2 class="title">{{ title }}</h2>
          <button ref="closeBtn" class="x" type="button" aria-label="닫기" @click="emit('close')">✕</button>
        </header>
        <div class="body">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(3, 7, 18, 0.62);
  backdrop-filter: blur(4px);
  animation: fade 0.2s ease;
}
.modal {
  display: flex;
  flex-direction: column;
  max-height: 88dvh;
  border-radius: 22px;
  background: #13203d;
  border: 1px solid var(--line);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
  animation: pop 0.32s cubic-bezier(0.3, 1.4, 0.5, 1);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 18px 14px 22px;
  border-bottom: 1px solid var(--line);
}
.title { margin: 0; font-size: 19px; }
.x {
  flex: none;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 0;
  background: rgba(255, 255, 255, 0.07);
  cursor: pointer;
}
.x:hover { background: rgba(255, 255, 255, 0.12); }
.body { overflow: auto; padding: 18px 22px 24px; overscroll-behavior: contain; }
@keyframes fade { from { opacity: 0; } }
@keyframes pop { from { opacity: 0; transform: translateY(16px) scale(0.96); } }
</style>
