<script setup lang="ts">
// 추첨 조작판: 어드민이 휴대폰으로 누르면 TV 화면에 실시간으로 연출된다
import { computed, onBeforeUnmount, ref } from 'vue'
import {
  addParticipants,
  clearCurrent,
  drawNext,
  removeParticipant,
  resetDraw,
  revealCurrent,
  subscribeDraw,
  type DrawState,
} from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { exportDrawResults } from '../../lib/exportExcel'
import { won } from '../../lib/format'
import { useGiftStore } from '../../lib/giftStore'
import { toast } from '../../lib/toast'

const { gifts } = useGiftStore()
const { members, privates, ownerOf } = useAdminStore()
const draw = ref<DrawState>({ participants: [], results: [], current: null })
const unsub = subscribeDraw((d) => (draw.value = d))
onBeforeUnmount(unsub)

const purchased = computed(() => gifts.value.filter((g) => g.purchased))
const giftById = computed(() => Object.fromEntries(gifts.value.map((g) => [g.id, g])))
const nameById = computed(() => Object.fromEntries(draw.value.participants.map((p) => [p.id, p.name])))
const winners = computed(() => new Set(draw.value.results.map((r) => r.participantId)))
const usedGifts = computed(() => new Set(draw.value.results.map((r) => r.giftId)))
const remainPeople = computed(() => draw.value.participants.filter((p) => !winners.value.has(p.id)).length)
const remainGifts = computed(() => purchased.value.filter((g) => !usedGifts.value.has(g.id)).length)
const busy = ref(false)

/* 명단 */
const bulk = ref('')
async function importMembers() {
  const have = new Set(draw.value.participants.map((p) => p.memberId).filter(Boolean))
  const list = members.value
    .filter((m) => !have.has(m.id))
    .map((m) => ({ name: privates.value[m.id]?.realName || m.nickname, memberId: m.id }))
  if (!list.length) return toast('새로 불러올 참여자가 없어요')
  await addParticipants(list)
  toast(`${list.length}명을 명단에 넣었어요`, 'ok')
}
async function addBulk() {
  const names = bulk.value
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!names.length) return
  await addParticipants(names.map((name) => ({ name })))
  bulk.value = ''
  toast(`${names.length}명을 추가했어요`, 'ok')
}

/* 내보내기 */
const exporting = ref(false)
async function exportExcel() {
  exporting.value = true
  try {
    await exportDrawResults(draw.value, gifts.value, ownerOf)
  } catch (e) {
    console.error(e)
    toast('엑셀 파일을 만들지 못했어요', 'error')
  } finally {
    exporting.value = false
  }
}

/* 진행 */
async function next() {
  busy.value = true
  try {
    await drawNext(draw.value, purchased.value.map((g) => g.id))
  } catch (e) {
    const m = (e as Error).message
    toast(m === 'NO_PARTICIPANT' ? '남은 참여자가 없어요' : m === 'NO_GIFT' ? '남은 구매 확정 선물이 없어요' : '추첨하지 못했어요', 'error')
  } finally {
    busy.value = false
  }
}
async function reset() {
  if (!confirm('추첨 결과를 모두 지울까요? (명단은 남아요)')) return
  await resetDraw()
  toast('추첨 결과를 초기화했어요', 'ok')
}
</script>

<template>
  <section class="draw">
    <div class="kpis">
      <div class="kpi"><span>추첨 명단</span><strong>{{ draw.participants.length }}명</strong></div>
      <div class="kpi"><span>구매 확정 선물</span><strong>{{ purchased.length }}개</strong></div>
      <div class="kpi"><span>남은 사람 / 선물</span><strong>{{ remainPeople }} / {{ remainGifts }}</strong></div>
      <div class="kpi"><span>진행한 추첨</span><strong>{{ draw.results.length }}회</strong></div>
    </div>

    <div class="card control">
      <h3 class="section-title">🎰 진행</h3>
      <p class="muted small">
        TV 링크를 연 화면에서 실시간으로 보여요. '뽑기' → 화면에서 룰렛이 돌고 → '공개'를 누르면 당첨자가 나타나요.
      </p>
      <div v-if="draw.current" class="now">
        <span class="muted">{{ draw.current.round }}번째 추첨</span>
        <strong>{{ nameById[draw.current.participantId] ?? '?' }}</strong>
        <span>→ {{ giftById[draw.current.giftId]?.name ?? '?' }}</span>
        <span class="pill">{{ draw.current.phase === 'spinning' ? '연출 중' : '공개됨' }}</span>
      </div>
      <div class="row">
        <button class="btn btn-primary" :disabled="busy || !remainPeople || !remainGifts || draw.current?.phase === 'spinning'" @click="next">
          🎁 {{ draw.results.length + 1 }}번째 뽑기
        </button>
        <button class="btn btn-gold" :disabled="draw.current?.phase !== 'spinning'" @click="revealCurrent">✨ 공개</button>
        <button class="btn btn-ghost" :disabled="!draw.current" @click="clearCurrent">화면 닫기</button>
        <button class="btn btn-danger" :disabled="!draw.results.length" @click="reset">결과 초기화</button>
      </div>
      <p v-if="!purchased.length" class="warn">선물 탭에서 '구매 확정'한 선물만 추첨에 나와요.</p>
    </div>

    <div class="two">
      <div class="card">
        <div class="row between">
          <h3 class="section-title">명단</h3>
          <button class="btn btn-ghost btn-sm" @click="importMembers">참여자 불러오기 (실명)</button>
        </div>
        <textarea v-model="bulk" class="input" rows="3" placeholder="직접 추가: 이름을 줄바꿈이나 쉼표로 구분" />
        <div class="row end"><button class="btn btn-ghost btn-sm" :disabled="!bulk.trim()" @click="addBulk">추가</button></div>
        <ul class="people">
          <li v-for="p in draw.participants" :key="p.id" :class="{ won: winners.has(p.id) }">
            <span>{{ p.name }}</span>
            <span v-if="winners.has(p.id)" class="pill">당첨</span>
            <button v-else class="x" :aria-label="`${p.name} 빼기`" @click="removeParticipant(p.id)">✕</button>
          </li>
          <li v-if="!draw.participants.length" class="muted">명단이 비어 있어요</li>
        </ul>
      </div>

      <div class="card">
        <div class="row between">
          <h3 class="section-title">결과</h3>
          <button class="btn btn-ghost btn-sm" :disabled="!draw.results.length || exporting" @click="exportExcel">
            {{ exporting ? '만드는 중…' : '엑셀로 내보내기' }}
          </button>
        </div>
        <table class="admin-table">
          <thead>
            <tr><th>#</th><th>당첨자</th><th>선물</th><th class="num">가격</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in draw.results" :key="r.giftId">
              <td>{{ r.round }}</td>
              <td><strong>{{ nameById[r.participantId] ?? '(빠진 사람)' }}</strong></td>
              <td>{{ giftById[r.giftId]?.name ?? '(삭제된 선물)' }}</td>
              <td class="num">{{ giftById[r.giftId] ? won(giftById[r.giftId].purchasedPrice ?? giftById[r.giftId].price) : '' }}</td>
            </tr>
            <tr v-if="!draw.results.length"><td colspan="4" class="muted center">아직 추첨 전이에요</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<style scoped>
.small { font-size: 14px; margin: 0 0 14px; line-height: 1.6; }
.control { margin-bottom: 16px; }
.now { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 12px 14px; margin-bottom: 14px; border-radius: 12px; background: rgba(233, 207, 134, 0.1); }
.now strong { font-size: 18px; color: var(--cream); }
.pill { font-size: 11px; padding: 2px 7px; border-radius: 6px; background: rgba(233, 207, 134, 0.2); color: var(--gold); }
.warn { color: #ffcf9a; font-size: 13px; margin: 12px 0 0; }
.two { display: grid; grid-template-columns: 1fr 1.3fr; gap: 16px; }
.end { justify-content: flex-end; margin: 8px 0 12px; }
.people { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.people li { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; background: rgba(6, 12, 28, 0.5); font-size: 14px; }
.people li.won { opacity: 0.55; }
.x { border: 0; background: none; cursor: pointer; color: var(--text-dim); padding: 0 2px; }
@media (max-width: 760px) {
  .two { grid-template-columns: 1fr; }
}
</style>
