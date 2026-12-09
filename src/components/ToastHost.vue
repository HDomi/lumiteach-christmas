<script setup lang="ts">
import { toasts } from '../lib/toast'
</script>

<template>
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" :class="['toast', t.tone]">{{ t.text }}</div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  left: 50%;
  bottom: max(24px, env(safe-area-inset-bottom));
  transform: translateX(-50%);
  z-index: 100;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  pointer-events: none;
  width: min(92vw, 420px);
}
.toast {
  padding: 12px 18px;
  border-radius: 14px;
  background: rgba(14, 24, 46, 0.95);
  border: 1px solid var(--line);
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
  font-weight: 600;
  text-align: center;
}
.toast.ok { border-color: rgba(120, 200, 150, 0.5); }
.toast.error { border-color: rgba(255, 140, 130, 0.6); color: #ffd2cc; }
.toast.gift { background: var(--red); color: #ffffff; border-color: transparent; }
.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(12px); }
</style>
