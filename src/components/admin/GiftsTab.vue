<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { deleteGift, updateGift } from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { dateTime, formatPriceInput, isHttpUrl, parsePrice, won } from '../../lib/format'
import { useGiftStore } from '../../lib/giftStore'
import { toast } from '../../lib/toast'
import type { Gift } from '../../lib/types'

const { gifts } = useGiftStore()
const { ownerOf } = useAdminStore()
const filter = ref<'all' | 'purchased' | 'pending'>('all')
const q = ref('')

const list = computed(() => {
  const term = q.value.trim().toLowerCase()
  return gifts.value.filter((g) => {
    if (filter.value === 'purchased' && !g.purchased) return false
    if (filter.value === 'pending' && g.purchased) return false
    if (!term) return true
    const o = ownerOf(g.id)
    return [g.name, o?.nickname, o?.realName].some((v) => v?.toLowerCase().includes(term))
  })
})
const purchased = computed(() => gifts.value.filter((g) => g.purchased))
const purchasedTotal = computed(() => purchased.value.reduce((a, g) => a + (g.purchasedPrice ?? g.price), 0))
const wishTotal = computed(() => gifts.value.reduce((a, g) => a + g.price, 0))

async function togglePurchased(g: Gift) {
  try {
    await updateGift(g.id, g.purchased ? { purchased: false, purchasedPrice: undefined } : { purchased: true })
  } catch {
    toast('바꾸지 못했어요', 'error')
  }
}

async function setPurchasedPrice(g: Gift, raw: string) {
  const n = parsePrice(raw)
  await updateGift(g.id, { purchasedPrice: Number.isNaN(n) ? undefined : n }).catch(() => toast('저장하지 못했어요', 'error'))
}

async function remove(g: Gift) {
  if (!confirm(`'${g.name}' 선물을 삭제할까요? 트리에서도 사라져요.`)) return
  try {
    await deleteGift(g.id, ownerOf(g.id)?.owner)
    toast('삭제했어요', 'ok')
  } catch {
    toast('삭제하지 못했어요', 'error')
  }
}

/* 수정 */
const editing = ref<Gift | null>(null)
const form = reactive({ name: '', price: '', url: '', message: '' })
function openEdit(g: Gift) {
  editing.value = g
  form.name = g.name
  form.price = g.price.toLocaleString('ko-KR')
  form.url = g.url
  form.message = g.message ?? ''
}
async function saveEdit() {
  const g = editing.value
  if (!g) return
  const price = parsePrice(form.price)
  if (!form.name.trim() || Number.isNaN(price) || price <= 0 || !isHttpUrl(form.url)) {
    toast('상품명 · 가격 · http(s) 링크를 확인해 주세요', 'error')
    return
  }
  try {
    await updateGift(g.id, { name: form.name.trim(), price, url: form.url.trim(), message: form.message.trim() || undefined })
    editing.value = null
    toast('수정했어요', 'ok')
  } catch {
    toast('수정하지 못했어요', 'error')
  }
}
</script>

<template>
  <section>
    <div class="kpis">
      <div class="kpi"><span>등록된 선물</span><strong>{{ gifts.length }}개</strong></div>
      <div class="kpi"><span>희망 선물 합계</span><strong>{{ won(wishTotal) }}</strong></div>
      <div class="kpi"><span>구매 확정</span><strong>{{ purchased.length }}개</strong></div>
      <div class="kpi"><span>구매 확정 총액</span><strong>{{ won(purchasedTotal) }}</strong></div>
    </div>

    <div class="row filters">
      <div class="chip-row">
        <button :class="['chip', { on: filter === 'all' }]" @click="filter = 'all'">전체</button>
        <button :class="['chip', { on: filter === 'pending' }]" @click="filter = 'pending'">미구매</button>
        <button :class="['chip', { on: filter === 'purchased' }]" @click="filter = 'purchased'">구매 확정</button>
      </div>
      <input v-model="q" class="input input-sm search" type="search" placeholder="상품명 · 닉네임 · 실명" />
    </div>

    <div class="card table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>상품</th>
            <th>등록자</th>
            <th class="num">희망가</th>
            <th>구매 확정</th>
            <th class="num">실제 구매가</th>
            <th>등록</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="g in list" :key="g.id" :class="{ dim: false }">
            <td class="prod">
              <a :href="g.url" target="_blank" rel="noopener noreferrer">{{ g.name }}</a>
              <small v-if="g.message" class="muted">“{{ g.message }}”</small>
            </td>
            <td>
              <strong>{{ ownerOf(g.id)?.realName || '—' }}</strong>
              <small class="muted">
                {{ ownerOf(g.id)?.nickname }}<template v-if="g.anonymous"> · 익명</template>
              </small>
            </td>
            <td class="num">{{ won(g.price) }}</td>
            <td>
              <label class="toggle">
                <input type="checkbox" :checked="g.purchased" @change="togglePurchased(g)" />
                <span>{{ g.purchased ? '확정' : '—' }}</span>
              </label>
            </td>
            <td class="num">
              <input
                v-if="g.purchased"
                class="input input-sm price"
                inputmode="numeric"
                :value="g.purchasedPrice != null ? g.purchasedPrice.toLocaleString('ko-KR') : ''"
                :placeholder="g.price.toLocaleString('ko-KR')"
                @change="setPurchasedPrice(g, ($event.target as HTMLInputElement).value)"
              />
            </td>
            <td class="muted nowrap">{{ dateTime(g.createdAt) }}</td>
            <td class="nowrap">
              <button class="btn btn-ghost btn-sm" @click="openEdit(g)">수정</button>
              <button class="btn btn-danger btn-sm" @click="remove(g)">삭제</button>
            </td>
          </tr>
          <tr v-if="!list.length">
            <td colspan="7" class="muted center">선물이 없어요</td>
          </tr>
        </tbody>
      </table>
    </div>

    <Teleport to="body">
      <div v-if="editing" class="edit-backdrop" @click.self="editing = null">
        <form class="card edit" @submit.prevent="saveEdit">
          <h3 class="section-title">선물 수정</h3>
          <div class="field"><label>상품명</label><input v-model="form.name" class="input" maxlength="60" /></div>
          <div class="field">
            <label>가격</label>
            <input :value="form.price" class="input" inputmode="numeric" @input="form.price = formatPriceInput(($event.target as HTMLInputElement).value)" />
          </div>
          <div class="field"><label>구매 링크</label><input v-model="form.url" class="input" type="url" /></div>
          <div class="field"><label>소원 메시지</label><textarea v-model="form.message" class="input" maxlength="300" /></div>
          <div class="row">
            <button type="button" class="btn btn-ghost" @click="editing = null">취소</button>
            <button class="btn btn-primary">저장</button>
          </div>
        </form>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.filters { margin-bottom: 12px; justify-content: space-between; }
.search { max-width: 260px; }
.prod a { color: var(--cream); font-weight: 600; text-decoration: none; }
.prod a:hover { text-decoration: underline; }
td small { display: block; font-size: 12px; margin-top: 2px; max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.price { width: 110px; text-align: right; }
.nowrap { white-space: nowrap; }
.nowrap .btn + .btn { margin-left: 6px; }
.edit-backdrop { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 20px; background: rgba(3, 7, 18, 0.65); }
.edit { width: min(100%, 440px); background: #13203d; }
.edit .row { justify-content: flex-end; }
</style>
