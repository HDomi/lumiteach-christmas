<script setup lang="ts">
import { ref } from 'vue'
import {
  createDisplay,
  createInvite,
  deleteDisplay,
  deleteInvite,
  saveSettings,
  setDisplayActive,
  setInviteActive,
} from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { dateTime, fromLocalInput } from '../../lib/format'
import { copyText, inviteLink, tvLink } from '../../lib/links'
import { session } from '../../lib/session'
import { toast } from '../../lib/toast'

const { invites, displays } = useAdminStore()
const inviteLabel = ref('')
const inviteExpire = ref('')
const tvLabel = ref('')

async function addInvite() {
  const code = await createInvite(inviteLabel.value.trim() || '초대 링크', fromLocalInput(inviteExpire.value))
  inviteLabel.value = ''
  inviteExpire.value = ''
  // 첫 초대 링크는 TV QR 로 바로 지정
  if (!session.settings.qrInviteCode) await saveSettings({ ...session.settings, qrInviteCode: code })
  await copy(inviteLink(code))
}
async function addDisplay() {
  const code = await createDisplay(tvLabel.value.trim() || 'TV')
  tvLabel.value = ''
  await copy(tvLink(code))
}
async function copy(text: string) {
  toast((await copyText(text)) ? '링크를 복사했어요 📋' : text, 'ok', 4000)
}
async function setQr(code: string) {
  await saveSettings({ ...session.settings, qrInviteCode: code, showInviteQr: true })
  toast('TV 화면 QR 을 이 링크로 바꿨어요', 'ok')
}
const confirmDel = (what: string) => confirm(`${what}을(를) 삭제할까요? 이 링크로는 더 이상 들어올 수 없어요.`)
const expired = (exp: number) => exp > 0 && Date.now() > exp
</script>

<template>
  <section class="grid">
    <div class="card">
      <h3 class="section-title">💌 초대 링크</h3>
      <p class="muted small">구성원에게 이 링크를 공유하면 닉네임을 정하고 소원을 걸 수 있어요.</p>
      <div class="row add">
        <input v-model="inviteLabel" class="input input-sm" placeholder="이름 (예: 전체 공지용)" />
        <input v-model="inviteExpire" class="input input-sm" type="datetime-local" title="만료 (비우면 없음)" />
        <button class="btn btn-primary btn-sm" @click="addInvite">만들고 복사</button>
      </div>
      <ul class="links">
        <li v-for="i in invites" :key="i.code" :class="{ off: !i.active || expired(i.expiresAt) }">
          <div class="meta">
            <strong>{{ i.label || '초대 링크' }}</strong>
            <span v-if="session.settings.qrInviteCode === i.code" class="pill">TV QR</span>
            <span v-if="expired(i.expiresAt)" class="pill red">만료</span>
            <small class="muted">
              {{ dateTime(i.createdAt) }} 생성<template v-if="i.expiresAt"> · {{ dateTime(i.expiresAt) }} 만료</template>
            </small>
            <span class="code">{{ inviteLink(i.code) }}</span>
          </div>
          <div class="row">
            <button class="btn btn-ghost btn-sm" @click="copy(inviteLink(i.code))">복사</button>
            <button v-if="session.settings.qrInviteCode !== i.code" class="btn btn-ghost btn-sm" @click="setQr(i.code)">TV QR 로</button>
            <label class="toggle small"><input type="checkbox" :checked="i.active" @change="setInviteActive(i.code, !i.active)" /> 사용</label>
            <button class="btn btn-danger btn-sm" @click="confirmDel('초대 링크') && deleteInvite(i.code)">삭제</button>
          </div>
        </li>
        <li v-if="!invites.length" class="muted">아직 초대 링크가 없어요</li>
      </ul>
    </div>

    <div class="card">
      <h3 class="section-title">📺 TV 링크</h3>
      <p class="muted small">회의실 TV 에서 열면 등록 없이 트리만 크게 보여 줘요. 행사가 끝나면 꺼 주세요.</p>
      <div class="row add">
        <input v-model="tvLabel" class="input input-sm" placeholder="이름 (예: 회의실 TV)" />
        <button class="btn btn-primary btn-sm" @click="addDisplay">만들고 복사</button>
      </div>
      <ul class="links">
        <li v-for="d in displays" :key="d.code" :class="{ off: !d.active }">
          <div class="meta">
            <strong>{{ d.label || 'TV' }}</strong>
            <small class="muted">{{ dateTime(d.createdAt) }} 생성</small>
            <span class="code">{{ tvLink(d.code) }}</span>
          </div>
          <div class="row">
            <button class="btn btn-ghost btn-sm" @click="copy(tvLink(d.code))">복사</button>
            <a class="btn btn-ghost btn-sm" :href="tvLink(d.code)" target="_blank" rel="noopener">열기</a>
            <label class="toggle small"><input type="checkbox" :checked="d.active" @change="setDisplayActive(d.code, !d.active)" /> 사용</label>
            <button class="btn btn-danger btn-sm" @click="confirmDel('TV 링크') && deleteDisplay(d.code)">삭제</button>
          </div>
        </li>
        <li v-if="!displays.length" class="muted">아직 TV 링크가 없어요</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.grid { display: grid; gap: 16px; }
.small { font-size: 14px; margin: 0 0 12px; }
.add { margin-bottom: 14px; }
.add .input { flex: 1; min-width: 160px; }
.links { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.links li { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 12px; border-radius: 12px; background: rgba(6, 12, 28, 0.45); }
.links li.off { opacity: 0.5; }
.meta { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.meta small { font-size: 12px; }
.pill { align-self: flex-start; font-size: 11px; padding: 2px 7px; border-radius: 6px; background: rgba(233, 207, 134, 0.2); color: var(--gold); }
.pill.red { background: rgba(255, 120, 110, 0.2); color: #ffb0a6; }
</style>
