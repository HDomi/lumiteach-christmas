<script setup lang="ts">
// 초대 링크 · TV 링크는 하나씩만 쓴다. 새로 바꾸면 이전 링크는 지워져 더 이상 들어올 수 없다
import { computed, ref } from 'vue'
import {
  createDisplay,
  createInvite,
  deleteDisplays,
  deleteInvites,
  saveSettings,
  setDisplayActive,
  setInviteActive,
} from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { dateTime } from '../../lib/format'
import { copyText, inviteLink, tvLink } from '../../lib/links'
import { session } from '../../lib/session'
import { toast } from '../../lib/toast'

const { invites, displays } = useAdminStore()
const busy = ref(false)

/* 지금 쓰는 링크: 초대 링크는 TV QR 로 지정된 것, 없으면 가장 최근 것. TV 링크는 가장 최근 것 (목록은 최신순) */
const invite = computed(() => invites.value.find((i) => i.code === session.settings.qrInviteCode) ?? invites.value[0] ?? null)
const display = computed(() => displays.value[0] ?? null)
const oldInvites = computed(() => invites.value.filter((i) => i.code !== invite.value?.code))
const oldDisplays = computed(() => displays.value.filter((d) => d.code !== display.value?.code))
const expired = (exp: number) => exp > 0 && Date.now() > exp

async function run(job: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  try {
    await job()
  } catch (e) {
    console.warn(e)
    toast('처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.', 'error')
  } finally {
    busy.value = false
  }
}
async function copy(text: string) {
  toast((await copyText(text)) ? '링크를 복사했어요 📋' : text, 'ok', 4000)
}
/** TV QR 이 늘 지금 초대 링크를 가리키게 맞춘다 */
async function pointQrTo(code: string) {
  if (session.settings.qrInviteCode !== code) await saveSettings({ ...session.settings, qrInviteCode: code })
}

function makeInvite() {
  const old = invites.value.map((i) => i.code)
  if (old.length && !confirm('새 초대 링크로 바꿀까요?\n지금 링크로는 더 이상 들어올 수 없어요. 이미 참여한 사람은 그대로예요.')) return
  run(async () => {
    const code = await createInvite('초대 링크', 0)
    await pointQrTo(code)
    if (old.length) await deleteInvites(old)
    await copy(inviteLink(code))
  })
}
function makeDisplay() {
  const old = displays.value.map((d) => d.code)
  if (old.length && !confirm('새 TV 링크로 바꿀까요?\n지금 TV 링크로 열어 둔 화면은 바로 닫혀요. 새 링크로 다시 열어 주세요.')) return
  run(async () => {
    const code = await createDisplay('TV')
    if (old.length) await deleteDisplays(old)
    await copy(tvLink(code))
  })
}
/* 삭제: 예전 링크까지 모두 지워 링크가 하나도 없는 상태로 만든다 (TV QR 도 끈다) */
function removeInvite() {
  if (!confirm('초대 링크를 삭제할까요?\n이 링크로는 더 이상 들어올 수 없어요. 이미 참여한 사람은 그대로예요.')) return
  const codes = invites.value.map((i) => i.code)
  run(async () => {
    if (session.settings.qrInviteCode) await saveSettings({ ...session.settings, qrInviteCode: '' })
    await deleteInvites(codes)
  })
}
function removeDisplay() {
  if (!confirm('TV 링크를 삭제할까요?\n이 링크로 열어 둔 화면은 바로 닫혀요.')) return
  const codes = displays.value.map((d) => d.code)
  run(() => deleteDisplays(codes))
}
function cleanInvites() {
  if (!invite.value || !confirm(`예전 초대 링크 ${oldInvites.value.length}개를 지울까요?\n그 링크로는 더 이상 들어올 수 없어요. 이미 참여한 사람은 그대로예요.`)) return
  const keep = invite.value.code
  run(async () => {
    await pointQrTo(keep)
    await deleteInvites(oldInvites.value.map((i) => i.code))
  })
}
function cleanDisplays() {
  if (!confirm(`예전 TV 링크 ${oldDisplays.value.length}개를 지울까요?\n그 링크로 열어 둔 화면은 바로 닫혀요.`)) return
  run(() => deleteDisplays(oldDisplays.value.map((d) => d.code)))
}
</script>

<template>
  <section class="grid">
    <div class="card">
      <h3 class="section-title">초대 링크</h3>
      <p class="muted small">구성원에게 이 링크를 공유하면 닉네임을 정하고 소원을 걸 수 있어요. TV 화면 QR 도 이 링크예요.</p>

      <div v-if="invite" class="link" :class="{ off: !invite.active || expired(invite.expiresAt) }">
        <div class="meta">
          <span class="url">{{ inviteLink(invite.code) }}</span>
          <small class="muted">
            {{ dateTime(invite.createdAt) }} 생성<template v-if="invite.expiresAt"> · {{ dateTime(invite.expiresAt) }} 만료</template>
            <span v-if="expired(invite.expiresAt)" class="pill red">만료</span>
            <span v-else-if="!invite.active" class="pill red">꺼짐</span>
          </small>
        </div>
        <div class="row">
          <button class="btn btn-primary btn-sm" @click="copy(inviteLink(invite.code))">복사</button>
          <label class="toggle small">
            <input type="checkbox" :checked="invite.active" :disabled="busy" @change="run(() => setInviteActive(invite!.code, !invite!.active))" /> 사용
          </label>
          <button class="btn btn-ghost btn-sm" :disabled="busy" @click="makeInvite">새 링크로 바꾸기</button>
          <button class="btn btn-danger btn-sm" :disabled="busy" @click="removeInvite">삭제</button>
        </div>
      </div>
      <div v-else class="empty">
        <span class="muted">아직 초대 링크가 없어요.</span>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="makeInvite">초대 링크 만들기</button>
      </div>

      <p v-if="oldInvites.length" class="leftover">
        예전에 만든 초대 링크 {{ oldInvites.length }}개가 아직 남아 있어 그 링크로도 들어올 수 있어요.
        <button class="btn btn-danger btn-sm" :disabled="busy" @click="cleanInvites">예전 링크 지우기</button>
      </p>
    </div>

    <div class="card">
      <h3 class="section-title">TV 링크</h3>
      <p class="muted small">회의실 TV 에서 열면 등록 없이 트리만 크게 보여 줘요. 화면 여러 대에서 같은 링크를 열어도 돼요. 행사가 끝나면 꺼 주세요.</p>

      <div v-if="display" class="link" :class="{ off: !display.active }">
        <div class="meta">
          <span class="url">{{ tvLink(display.code) }}</span>
          <small class="muted">
            {{ dateTime(display.createdAt) }} 생성
            <span v-if="!display.active" class="pill red">꺼짐</span>
          </small>
        </div>
        <div class="row">
          <button class="btn btn-primary btn-sm" @click="copy(tvLink(display.code))">복사</button>
          <a class="btn btn-ghost btn-sm" :href="tvLink(display.code)" target="_blank" rel="noopener">열기</a>
          <label class="toggle small">
            <input type="checkbox" :checked="display.active" :disabled="busy" @change="run(() => setDisplayActive(display!.code, !display!.active))" /> 사용
          </label>
          <button class="btn btn-ghost btn-sm" :disabled="busy" @click="makeDisplay">새 링크로 바꾸기</button>
          <button class="btn btn-danger btn-sm" :disabled="busy" @click="removeDisplay">삭제</button>
        </div>
      </div>
      <div v-else class="empty">
        <span class="muted">아직 TV 링크가 없어요.</span>
        <button class="btn btn-primary btn-sm" :disabled="busy" @click="makeDisplay">TV 링크 만들기</button>
      </div>

      <p v-if="oldDisplays.length" class="leftover">
        예전에 만든 TV 링크 {{ oldDisplays.length }}개가 아직 남아 있어요.
        <button class="btn btn-danger btn-sm" :disabled="busy" @click="cleanDisplays">예전 링크 지우기</button>
      </p>
    </div>
  </section>
</template>

<style scoped>
.grid { display: grid; gap: 16px; }
.small { font-size: 14px; margin: 0 0 12px; }
.link,
.empty { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px; border-radius: 12px; background: rgba(6, 12, 28, 0.45); }
.link.off .meta { opacity: 0.5; }
.meta { display: flex; flex-direction: column; gap: 4px; min-width: 0; flex: 1; }
.url { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; color: var(--gold); word-break: break-all; }
.meta small { font-size: 12px; display: flex; align-items: center; gap: 6px; }
.pill { font-size: 11px; padding: 2px 7px; border-radius: 6px; }
.pill.red { background: rgba(255, 120, 110, 0.2); color: #ffb0a6; }
.leftover { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin: 10px 0 0; padding: 10px 12px; border-radius: 10px; background: rgba(255, 207, 154, 0.08); color: #ffcf9a; font-size: 13px; line-height: 1.5; }
</style>
