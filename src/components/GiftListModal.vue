<script setup lang="ts">
// 지금까지 걸린 선물을 모달로 훑어본다 (참여 화면용, 헤더 없이도 볼 수 있게)
import { computed, ref } from 'vue'
import { won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import type { Gift } from '../lib/types'
import BaseModal from './BaseModal.vue'
import GiftCard from './GiftCard.vue'
import GiftModal from './GiftModal.vue'

const emit = defineEmits<{ close: [] }>()
const { gifts, giftsReady } = useGiftStore()
const selected = ref<Gift | null>(null)
const total = computed(() => gifts.value.reduce((a, g) => a + g.price, 0))
</script>

<template>
  <BaseModal title="지금 걸린 선물" :width="760" @close="emit('close')">
    <p v-if="!giftsReady" class="muted center pad">불러오는 중…</p>
    <p v-else-if="!gifts.length" class="muted center pad">아직 걸린 소원이 없어요. 첫 소원의 주인공이 되어 보세요!</p>
    <template v-else>
      <p class="sum">
        지금까지 <strong>{{ gifts.length }}개</strong>의 소원이 걸렸어요 · 합계 {{ won(total) }}
      </p>
      <div class="grid">
        <GiftCard v-for="g in gifts" :key="g.id" :gift="g" @open="selected = g" />
      </div>
    </template>
    <GiftModal v-if="selected" :gift="selected" @close="selected = null" />
  </BaseModal>
</template>

<style scoped>
.pad { padding: 40px 0; }
.sum { margin: 0 0 14px; color: var(--text-dim); font-size: 14px; }
.sum strong { color: var(--text); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; }
@media (max-width: 420px) {
  .grid { grid-template-columns: 1fr 1fr; gap: 10px; }
}
</style>
