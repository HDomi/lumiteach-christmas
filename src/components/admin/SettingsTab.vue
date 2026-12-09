<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { saveSettings } from '../../lib/api'
import { formatPriceInput, fromLocalInput, parsePrice, toLocalInput } from '../../lib/format'
import { session } from '../../lib/session'
import { toast } from '../../lib/toast'

const form = reactive({
  eventTag: '',
  eventTitle: '',
  eventSubtitle: '',
  eventDate: '',
  deadline: '',
  registrationOpen: true,
  priceCap: '',
  maxPerMember: 0,
  showInviteQr: false,
})
const dirty = ref(false)

function load() {
  const s = session.settings
  Object.assign(form, {
    eventTag: s.eventTag,
    eventTitle: s.eventTitle,
    eventSubtitle: s.eventSubtitle,
    eventDate: toLocalInput(s.eventDate),
    deadline: toLocalInput(s.deadline),
    registrationOpen: s.registrationOpen,
    priceCap: s.priceCap ? s.priceCap.toLocaleString('ko-KR') : '',
    maxPerMember: s.maxPerMember,
    showInviteQr: s.showInviteQr,
  })
  dirty.value = false
}
watch(() => session.settings, () => !dirty.value && load(), { immediate: true, deep: true })

async function save() {
  const cap = parsePrice(form.priceCap)
  try {
    await saveSettings({
      ...session.settings,
      eventTag: form.eventTag.trim(),
      eventTitle: form.eventTitle.trim() || '루미친 크리스마스',
      eventSubtitle: form.eventSubtitle.trim(),
      eventDate: fromLocalInput(form.eventDate),
      deadline: fromLocalInput(form.deadline),
      registrationOpen: form.registrationOpen,
      priceCap: Number.isNaN(cap) ? 0 : cap,
      maxPerMember: Math.max(0, Math.min(99, Math.floor(Number(form.maxPerMember) || 0))),
      showInviteQr: form.showInviteQr,
    })
    dirty.value = false
    toast('설정을 저장했어요', 'ok')
  } catch {
    toast('저장하지 못했어요', 'error')
  }
}
</script>

<template>
  <form class="card settings" @input="dirty = true" @change="dirty = true" @submit.prevent="save">
    <h3 class="section-title">행사 정보</h3>
    <div class="field"><label>상단 영문 문구</label><input v-model="form.eventTag" class="input" /></div>
    <div class="field"><label>행사명</label><input v-model="form.eventTitle" class="input" /></div>
    <div class="field"><label>소개 문구</label><input v-model="form.eventSubtitle" class="input" /></div>
    <div class="two">
      <div class="field"><label>행사 일시</label><input v-model="form.eventDate" class="input" type="datetime-local" /></div>
      <div class="field">
        <label>소원 등록 마감</label>
        <input v-model="form.deadline" class="input" type="datetime-local" />
        <span class="hint">비우면 마감 없음. 메인 화면 D-day 에 쓰여요.</span>
      </div>
    </div>

    <h3 class="section-title mt">등록 규칙</h3>
    <label class="toggle"><input v-model="form.registrationOpen" type="checkbox" /> 소원 등록 받기</label>
    <div class="two mt-s">
      <div class="field">
        <label>선물 가격 상한</label>
        <input :value="form.priceCap" class="input" inputmode="numeric" placeholder="비우면 제한 없음" @input="form.priceCap = formatPriceInput(($event.target as HTMLInputElement).value)" />
      </div>
      <div class="field">
        <label>1인당 최대 등록 개수</label>
        <input v-model.number="form.maxPerMember" class="input" type="number" min="0" max="99" />
        <span class="hint">0 이면 제한 없음. 줄여도 이미 건 선물은 남아요.</span>
      </div>
    </div>

    <h3 class="section-title mt">TV 화면</h3>
    <label class="toggle"><input v-model="form.showInviteQr" type="checkbox" /> TV 화면에 초대 링크 QR 보여 주기</label>
    <p class="hint">QR 에 쓸 초대 링크는 '초대 · TV 링크' 탭에서 고를 수 있어요.</p>

    <div class="row end">
      <button type="button" class="btn btn-ghost" :disabled="!dirty" @click="load">되돌리기</button>
      <button class="btn btn-primary" :disabled="!dirty">저장</button>
    </div>
  </form>
</template>

<style scoped>
.settings { max-width: 720px; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.mt { margin-top: 24px; }
.mt-s { margin-top: 14px; }
.hint { font-size: 12.5px; color: var(--text-dim); }
.end { justify-content: flex-end; margin-top: 20px; }
@media (max-width: 560px) {
  .two { grid-template-columns: 1fr; }
}
</style>
