<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { saveBudget, subscribeBudget } from '../../lib/api'
import { won } from '../../lib/format'
import { useGiftStore } from '../../lib/giftStore'
import { toast } from '../../lib/toast'
import { RANKS, type BudgetCounts } from '../../lib/types'

const { gifts } = useGiftStore()
const counts = reactive<BudgetCounts>({ intern: 0, staff: 0, lead: 0, director: 0, ceo: 0 })
const dirty = ref(false)
const unsub = subscribeBudget((c) => {
  if (dirty.value) return
  for (const r of RANKS) counts[r.key] = c[r.key] ?? 0
})
onBeforeUnmount(unsub)

const people = computed(() => RANKS.reduce((a, r) => a + (counts[r.key] || 0), 0))
const total = computed(() => RANKS.reduce((a, r) => a + (counts[r.key] || 0) * r.amount, 0))
const purchased = computed(() => gifts.value.filter((g) => g.purchased).reduce((a, g) => a + (g.purchasedPrice ?? g.price), 0))
const remain = computed(() => total.value - purchased.value)

async function save() {
  try {
    await saveBudget({ ...counts })
    dirty.value = false
    toast('인원을 저장했어요', 'ok')
  } catch {
    toast('저장하지 못했어요', 'error')
  }
}
</script>

<template>
  <section class="budget">
    <div class="kpis">
      <div class="kpi"><span>전체 참여 인원</span><strong>{{ people }}명</strong></div>
      <div class="kpi"><span>총 모금액</span><strong>{{ won(total) }}</strong></div>
      <div class="kpi"><span>구매 확정 총액</span><strong>{{ won(purchased) }}</strong></div>
      <div class="kpi">
        <span>잔여 예산</span><strong :class="{ danger: remain < 0 }">{{ won(remain) }}</strong>
      </div>
    </div>

    <form class="card" @submit.prevent="save">
      <h3 class="section-title">직급별 참여 인원</h3>
      <table class="admin-table">
        <thead>
          <tr><th>구분</th><th class="num">1인당</th><th class="num">인원</th><th class="num">소계</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in RANKS" :key="r.key">
            <td>{{ r.label }}</td>
            <td class="num">{{ won(r.amount) }}</td>
            <td class="num">
              <input v-model.number="counts[r.key]" class="input input-sm n" type="number" min="0" @input="dirty = true" />
            </td>
            <td class="num">{{ won((counts[r.key] || 0) * r.amount) }}</td>
          </tr>
        </tbody>
      </table>
      <div class="row end">
        <button class="btn btn-primary" :disabled="!dirty">저장</button>
      </div>
    </form>
  </section>
</template>

<style scoped>
.budget { max-width: 760px; }
.n { width: 80px; text-align: right; }
.end { justify-content: flex-end; margin-top: 14px; }
</style>
