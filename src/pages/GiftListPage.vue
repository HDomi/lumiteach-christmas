<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import GiftCard from '../components/GiftCard.vue'
import GiftModal from '../components/GiftModal.vue'
import { subscribeMySlots } from '../lib/api'
import { won } from '../lib/format'
import { useGiftStore } from '../lib/giftStore'
import { session } from '../lib/session'
import type { Gift } from '../lib/types'

const { gifts, giftsReady } = useGiftStore()
const tab = ref<'all' | 'mine'>('all')
const q = ref('')
const selected = ref<Gift | null>(null)

const mySlots = ref<Record<string, string>>({})
let unsub: (() => void) | null = null
watch(
  () => session.memberId,
  (mid) => {
    unsub?.()
    unsub = mid ? subscribeMySlots(mid, (v) => (mySlots.value = v)) : null
  },
  { immediate: true },
)
onBeforeUnmount(() => unsub?.())
const myIds = computed(() => new Set(Object.values(mySlots.value)))

const list = computed(() => {
  const term = q.value.trim().toLowerCase()
  return gifts.value.filter(
    (g) =>
      (tab.value === 'all' || myIds.value.has(g.id)) &&
      (!term || g.name.toLowerCase().includes(term) || (!g.anonymous && g.displayName?.toLowerCase().includes(term))),
  )
})
const total = computed(() => gifts.value.reduce((a, g) => a + g.price, 0))
</script>

<template>
  <main class="page wide">
    <h1 class="page-title">전체 선물 목록</h1>
    <p class="page-desc">
      지금까지 <strong>{{ gifts.length }}개</strong>의 소원이 걸렸어요 · 합계 {{ won(total) }}
    </p>

    <div class="bar">
      <div v-if="session.memberId" class="tabs">
        <button :class="{ on: tab === 'all' }" @click="tab = 'all'">전체</button>
        <button :class="{ on: tab === 'mine' }" @click="tab = 'mine'">내 소원 {{ myIds.size }}</button>
      </div>
      <input v-model="q" class="input search" type="search" placeholder="상품명 · 닉네임 검색" />
    </div>

    <p v-if="!giftsReady" class="muted center">불러오는 중…</p>
    <p v-else-if="!list.length" class="muted center empty">
      {{ tab === 'mine' ? '아직 건 소원이 없어요.' : '조건에 맞는 선물이 없어요.' }}
      <RouterLink v-if="session.memberId" to="/register">소원 걸러 가기 →</RouterLink>
    </p>
    <div v-else class="grid">
      <GiftCard v-for="g in list" :key="g.id" :gift="g" :mine="myIds.has(g.id)" @open="selected = g" />
    </div>

    <GiftModal v-if="selected" :gift="selected" @close="selected = null" />
  </main>
</template>

<style scoped>
.wide { width: min(100%, 1080px); }
.bar { display: flex; gap: 12px; align-items: center; margin-bottom: 18px; flex-wrap: wrap; }
.tabs { display: flex; gap: 4px; padding: 4px; border-radius: 12px; background: rgba(6, 12, 28, 0.55); }
.tabs button { border: 0; background: none; padding: 8px 14px; border-radius: 9px; cursor: pointer; color: var(--text-dim); font-weight: 600; }
.tabs button.on { background: var(--bg-700); color: var(--cream); }
.search { flex: 1; min-width: 200px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 14px; }
.empty { padding: 60px 0; line-height: 2; }
.empty a { color: var(--gold); }
@media (max-width: 420px) {
  .grid { grid-template-columns: 1fr 1fr; gap: 10px; }
}
</style>
