<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { won } from '../lib/format'
import { giftImage } from '../lib/image'
import type { Gift } from '../lib/types'
import GiftImage from './GiftImage.vue'

const props = defineProps<{ gift: Gift; mine?: boolean }>()
defineEmits<{ open: [] }>()
const root = ref<HTMLElement>()
const src = ref<string | null>(props.gift.imageUrl ?? null)

// 화면에 보일 때 이미지를 불러온다
onMounted(() => {
  if (!props.gift.hasImage || !root.value) return
  const io = new IntersectionObserver(async ([e]) => {
    if (!e.isIntersecting) return
    io.disconnect()
    src.value = await giftImage(props.gift.id)
  })
  io.observe(root.value)
})
</script>

<template>
  <article ref="root" class="gift-card">
    <button type="button" class="hit" :aria-label="`${gift.name} 자세히 보기`" @click="$emit('open')">
      <GiftImage :src="src" :gift="gift" class="thumb" />
      <div class="info">
        <p class="by">
          {{ gift.anonymous ? '익명' : gift.displayName }}
          <span v-if="mine" class="mine">내 소원</span>
          <span v-if="gift.purchased" class="bought">구매 확정</span>
        </p>
        <h3 class="name">{{ gift.name }}</h3>
        <p class="price">{{ won(gift.price) }}</p>
      </div>
    </button>
    <a class="buy" :href="gift.url" target="_blank" rel="noopener noreferrer">구매 링크 ↗</a>
  </article>
</template>

<style scoped>
.gift-card {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  background: var(--card);
  border: 1px solid var(--line);
  backdrop-filter: blur(6px);
  display: flex;
  flex-direction: column;
}
.hit { border: 0; padding: 0; background: none; text-align: left; cursor: pointer; display: block; width: 100%; }
.thumb { aspect-ratio: 1; }
.info { padding: 12px 14px 4px; }
.by { margin: 0; font-size: 12.5px; color: var(--gold); display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.mine, .bought { font-size: 11px; padding: 2px 6px; border-radius: 6px; }
.mine { background: rgba(233, 207, 134, 0.18); }
.bought { background: rgba(120, 200, 150, 0.2); color: #a8e0b9; }
.name { margin: 6px 0 4px; font-size: 15.5px; line-height: 1.35; word-break: keep-all; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.price { margin: 0; font-weight: 700; color: var(--cream); }
.buy { margin: 8px 14px 14px; font-size: 13px; color: var(--gold); text-decoration: none; }
</style>
