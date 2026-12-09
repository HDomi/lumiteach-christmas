<script setup lang="ts">
// 공유 링크용 선물 상세 (#/gifts/:id)
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import GiftImage from '../components/GiftImage.vue'
import { dateTime, won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import { giftImage } from '../lib/image'

const route = useRoute()
const { gifts, giftsReady } = useGiftStore()
const gift = computed(() => gifts.value.find((g) => g.id === route.params.id))
const src = ref<string | null>(null)
watch(
  gift,
  async (g) => {
    src.value = g?.imageUrl ?? null
    if (g?.hasImage) src.value = await giftImage(g.id)
  },
  { immediate: true },
)
</script>

<template>
  <main class="page narrow">
    <RouterLink to="/gifts" class="back">← 선물 목록</RouterLink>
    <p v-if="!giftsReady" class="muted center">불러오는 중…</p>
    <div v-else-if="!gift" class="card center">삭제되었거나 없는 선물이에요.</div>
    <article v-else class="card detail">
      <GiftImage :src="src" :gift="gift" class="img" />
      <p class="by">{{ gift.anonymous ? '익명의 소원' : `${gift.displayName}님의 소원` }} · {{ dateTime(gift.createdAt) }}</p>
      <h1 class="name">{{ gift.name }}</h1>
      <p class="price">{{ won(gift.price) }}</p>
      <p v-if="gift.message" class="msg">“{{ gift.message }}”</p>
      <a class="btn btn-primary btn-block" :href="gift.url" target="_blank" rel="noopener noreferrer">상품 구매 페이지 보기 ↗</a>
    </article>
  </main>
</template>

<style scoped>
.narrow { width: min(100%, 480px); }
.back { color: var(--gold); text-decoration: none; font-size: 14px; display: inline-block; margin-bottom: 14px; }
.detail { padding: 0 0 20px; overflow: hidden; }
.detail > :not(.img) { margin-left: 20px; margin-right: 20px; }
.img { aspect-ratio: 4 / 3; margin-bottom: 16px; }
.by { color: var(--gold); font-size: 13.5px; margin-top: 0; }
.name { font-size: 22px; margin: 6px 0; word-break: keep-all; }
.price { font-size: 20px; font-weight: 700; margin: 0 0 14px; }
.msg { background: rgba(244, 231, 197, 0.08); padding: 14px; border-radius: 12px; line-height: 1.6; white-space: pre-wrap; }
.detail .btn { width: calc(100% - 40px); }
</style>
