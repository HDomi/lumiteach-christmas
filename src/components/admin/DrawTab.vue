<script setup lang="ts">
// 추첨 조작판: '추첨 시작'을 누르면 TV 화면에서 오너먼트가 떨어지며 선물 카드가 비싼 순으로 세워진다
import { computed, onBeforeUnmount, ref } from 'vue'
import { resetDraw, startDrawStage, subscribeDrawStage, type DrawStage } from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { byPriceDesc, giftPrice } from '../../lib/draw'
import { won } from '../../lib/format'
import { useGiftStore } from '../../lib/giftStore'
import { toast } from '../../lib/toast'

const { gifts } = useGiftStore()
const { members } = useAdminStore()
const stage = ref<DrawStage | null>(null)
const unsub = subscribeDrawStage((s) => (stage.value = s))
onBeforeUnmount(unsub)

const stageLabel = computed(() => (!stage.value ? '추첨 전' : stage.value.doneAt ? '추첨 완료' : '추첨 진행 중'))
const order = computed(() => byPriceDesc(gifts.value))
const busy = ref(false)

async function start() {
  if (stage.value && !confirm('TV 화면에서 처음부터 다시 연출할까요?')) return
  busy.value = true
  try {
    await startDrawStage()
    toast('TV 화면에서 추첨을 시작했어요 🎄', 'ok')
  } catch {
    toast('추첨을 시작하지 못했어요', 'error')
  } finally {
    busy.value = false
  }
}
async function reset() {
  if (!confirm('TV 화면을 추첨 전으로 되돌릴까요?')) return
  await resetDraw()
  toast('추첨 전으로 되돌렸어요', 'ok')
}
</script>

<template>
  <section class="draw">
    <div class="kpis">
      <div class="kpi"><span>참여자</span><strong>{{ members.length }}명</strong></div>
      <div class="kpi"><span>트리에 걸린 소원</span><strong>{{ gifts.length }}개</strong></div>
      <div class="kpi"><span>TV 화면</span><strong>{{ stageLabel }}</strong></div>
    </div>

    <div class="card control">
      <h3 class="section-title">🎄 진행</h3>
      <p class="muted small">
        '추첨 시작'을 누르면 TV 링크를 연 화면에서 오너먼트가 하나씩 떨어져 나오며 선물 카드가 비싼 순으로 오른쪽에 세워지고,
        다 세워지면 트리 위에 '추첨 시작' 타이틀이 떠요.
      </p>
      <div class="row">
        <button class="btn btn-primary" :disabled="busy || !gifts.length" @click="start">
          {{ stage ? '↻ 처음부터 다시 연출' : '🎄 추첨 시작' }}
        </button>
        <button class="btn btn-ghost" :disabled="!stage" @click="reset">추첨 전으로 되돌리기</button>
      </div>
      <p v-if="!gifts.length" class="warn">트리에 걸린 소원이 없어요.</p>
    </div>

    <div class="card">
      <h3 class="section-title">카드 순서 (TV 오른쪽 위에서부터)</h3>
      <table class="admin-table">
        <thead>
          <tr><th>등수</th><th>선물</th><th class="num">가격</th></tr>
        </thead>
        <tbody>
          <tr v-for="(g, i) in order" :key="g.id">
            <td>{{ i + 1 }}</td>
            <td>{{ g.name }}</td>
            <td class="num">{{ won(giftPrice(g)) }}</td>
          </tr>
          <tr v-if="!order.length"><td colspan="3" class="muted center">아직 소원이 없어요</td></tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.small { font-size: 14px; margin: 0 0 14px; line-height: 1.6; }
.control { margin-bottom: 16px; }
.warn { color: #ffcf9a; font-size: 13px; margin: 12px 0 0; }
</style>
