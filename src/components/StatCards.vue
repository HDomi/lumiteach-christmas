<script setup lang="ts">
import { computed } from 'vue'
import { dday } from '../lib/format'

const props = defineProps<{ count: number; deadline: number; open: boolean }>()
const d = computed(() => (props.open ? dday(props.deadline) : '마감'))
</script>

<template>
  <div class="stats">
    <div class="stat">
      <span class="label">등록된 소원</span>
      <strong class="value">{{ count }}개</strong>
    </div>
    <div class="stat">
      <span class="label">등록 마감</span>
      <strong class="value">{{ d }}</strong>
    </div>
  </div>
</template>

<style scoped>
.stats { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 12px;
  border-radius: var(--radius);
  background: rgba(16, 27, 52, 0.78);
  backdrop-filter: blur(6px);
}
.label { color: var(--text-dim); font-size: 15px; }
.value { font-size: 26px; color: var(--cream); }
</style>
