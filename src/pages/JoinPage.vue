<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { claimMember, fetchInvite, isInviteUsable, isNicknameTaken, joinWithInvite } from '../lib/api'
import { NICKNAME_FORBIDDEN } from '../lib/format'
import { session, whenProfileReady } from '../lib/session'
import { toast } from '../lib/toast'
import type { Invite } from '../lib/types'

const route = useRoute()
const router = useRouter()
const code = computed(() => (typeof route.params.code === 'string' ? route.params.code : ''))

const invite = ref<Invite | null>(null)
const inviteState = ref<'none' | 'loading' | 'ok' | 'invalid'>('none')
const tab = ref<'join' | 'claim'>('join')
const busy = ref(false)

watch(
  code,
  async (c) => {
    if (!c) {
      inviteState.value = 'none'
      tab.value = 'claim'
      return
    }
    inviteState.value = 'loading'
    await whenProfileReady()
    invite.value = await fetchInvite(c).catch(() => null)
    inviteState.value = isInviteUsable(invite.value) ? 'ok' : 'invalid'
    if (inviteState.value !== 'ok') tab.value = 'claim'
  },
  { immediate: true },
)

/* 처음 참여 */
const form = reactive({ realName: '', nickname: '', pin: '', pin2: '' })
const nickTaken = ref(false)
const touched = reactive({ realName: false, nickname: false, pin: false, pin2: false })

const errors = computed(() => ({
  realName: !form.realName.trim() ? '이름을 입력해 주세요' : form.realName.trim().length > 20 ? '20자 이내로 입력해 주세요' : '',
  nickname: (() => {
    const n = form.nickname.trim()
    if (n.length < 2 || n.length > 12) return '2~12자로 정해 주세요'
    if (NICKNAME_FORBIDDEN.test(n)) return '. $ # [ ] / 는 쓸 수 없어요'
    if (nickTaken.value) return '이미 누가 쓰고 있는 닉네임이에요'
    return ''
  })(),
  pin: /^\d{4}$/.test(form.pin) ? '' : '숫자 4자리로 정해 주세요',
  pin2: form.pin2 === form.pin ? '' : 'PIN 이 서로 달라요',
}))
const valid = computed(() => Object.values(errors.value).every((e) => !e))

async function checkNick() {
  touched.nickname = true
  const n = form.nickname.trim()
  nickTaken.value = n.length >= 2 ? await isNicknameTaken(n).catch(() => false) : false
}
watch(
  () => form.nickname,
  () => (nickTaken.value = false),
)

async function submitJoin() {
  Object.keys(touched).forEach((k) => (touched[k as keyof typeof touched] = true))
  if (!valid.value || !session.uid) return
  busy.value = true
  try {
    await checkNick()
    if (nickTaken.value) return
    await joinWithInvite({ uid: session.uid, code: code.value, realName: form.realName, nickname: form.nickname, pin: form.pin })
    toast(`${form.nickname.trim()}님, 환영해요! 🎄`, 'ok')
    router.replace({ name: 'main' })
  } catch (e) {
    console.warn(e)
    toast('참여하지 못했어요. 링크가 꺼졌거나 닉네임이 겹쳤을 수 있어요.', 'error', 4500)
  } finally {
    busy.value = false
  }
}

/* 다른 기기에서 이어하기 */
const claim = reactive({ nickname: '', pin: '' })
const claimError = ref('')
async function submitClaim() {
  claimError.value = ''
  if (!claim.nickname.trim() || !/^\d{4}$/.test(claim.pin) || !session.uid) {
    claimError.value = '닉네임과 PIN 4자리를 입력해 주세요'
    return
  }
  busy.value = true
  try {
    await claimMember({ uid: session.uid, nickname: claim.nickname, pin: claim.pin })
    toast('이 기기에서도 이어서 참여해요 🎁', 'ok')
    router.replace({ name: 'main' })
  } catch (e) {
    const m = (e as Error).message
    claimError.value = m === 'NICKNAME_NOT_FOUND' ? '그런 닉네임이 없어요' : 'PIN 이 맞지 않아요'
  } finally {
    busy.value = false
  }
}

const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, 4)
</script>

<template>
  <main class="page narrow">
    <h1 class="page-title">루미의 소원 트리 참여하기</h1>

    <div v-if="session.memberId" class="card center">
      <p>
        이미 <strong>{{ session.member?.nickname }}</strong>님으로 참여했어요.
      </p>
      <RouterLink to="/" class="btn btn-primary btn-block">트리 보러 가기</RouterLink>
    </div>

    <template v-else>
      <p class="page-desc">
        트리에 걸릴 <strong>닉네임</strong>을 정해 주세요. 실명은 관리자만 볼 수 있어요.
      </p>

      <div class="tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'join'" :class="{ on: tab === 'join' }" @click="tab = 'join'">처음 참여</button>
        <button role="tab" :aria-selected="tab === 'claim'" :class="{ on: tab === 'claim' }" @click="tab = 'claim'">다른 기기에서 이어하기</button>
      </div>

      <section v-if="tab === 'join'" class="card">
        <p v-if="inviteState === 'loading'" class="muted center">초대 링크를 확인하는 중…</p>
        <div v-else-if="inviteState !== 'ok'" class="center">
          <p class="warn">
            {{ inviteState === 'none' ? '초대 링크로 들어와야 처음 참여할 수 있어요.' : '사용할 수 없는 초대 링크예요. 관리자에게 새 링크를 받아 주세요.' }}
          </p>
        </div>
        <form v-else novalidate @submit.prevent="submitJoin">
          <div class="field">
            <label for="realName">이름 (실명)<span class="req">*</span></label>
            <input id="realName" v-model="form.realName" class="input" maxlength="20" autocomplete="name" @blur="touched.realName = true" />
            <span class="hint">관리자만 볼 수 있어요. 추첨 명단에 쓰여요.</span>
            <span v-if="touched.realName && errors.realName" class="err">{{ errors.realName }}</span>
          </div>
          <div class="field">
            <label for="nickname">닉네임<span class="req">*</span></label>
            <input id="nickname" v-model="form.nickname" class="input" maxlength="12" autocomplete="nickname" @blur="checkNick" />
            <span class="hint">트리와 목록에 보이는 이름이에요 (2~12자).</span>
            <span v-if="touched.nickname && errors.nickname" class="err">{{ errors.nickname }}</span>
          </div>
          <div class="row2">
            <div class="field">
              <label for="pin">PIN 4자리<span class="req">*</span></label>
              <input
                id="pin"
                :value="form.pin"
                class="input"
                inputmode="numeric"
                type="password"
                autocomplete="new-password"
                @input="form.pin = digitsOnly(($event.target as HTMLInputElement).value)"
                @blur="touched.pin = true"
              />
              <span v-if="touched.pin && errors.pin" class="err">{{ errors.pin }}</span>
            </div>
            <div class="field">
              <label for="pin2">PIN 확인<span class="req">*</span></label>
              <input
                id="pin2"
                :value="form.pin2"
                class="input"
                inputmode="numeric"
                type="password"
                autocomplete="new-password"
                @input="form.pin2 = digitsOnly(($event.target as HTMLInputElement).value)"
                @blur="touched.pin2 = true"
              />
              <span v-if="touched.pin2 && errors.pin2" class="err">{{ errors.pin2 }}</span>
            </div>
          </div>
          <p class="hint-box">📱 PC에서 참여하고 휴대폰으로 다시 들어올 때 닉네임 + PIN 으로 이어갈 수 있어요.</p>
          <button class="btn btn-primary btn-block" :disabled="busy">{{ busy ? '참여하는 중…' : '참여하고 트리 보러 가기' }}</button>
        </form>
      </section>

      <section v-else class="card">
        <form novalidate @submit.prevent="submitClaim">
          <div class="field">
            <label for="cnick">닉네임</label>
            <input id="cnick" v-model="claim.nickname" class="input" maxlength="12" />
          </div>
          <div class="field">
            <label for="cpin">PIN 4자리</label>
            <input
              id="cpin"
              :value="claim.pin"
              class="input"
              inputmode="numeric"
              type="password"
              @input="claim.pin = digitsOnly(($event.target as HTMLInputElement).value)"
            />
          </div>
          <p v-if="claimError" class="err">{{ claimError }}</p>
          <button class="btn btn-primary btn-block" :disabled="busy">{{ busy ? '확인하는 중…' : '이어서 참여하기' }}</button>
        </form>
      </section>
    </template>
  </main>
</template>

<style scoped>
.narrow { width: min(100%, 480px); }
.tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 14px; padding: 5px; border-radius: 14px; background: rgba(6, 12, 28, 0.55); }
.tabs button { border: 0; background: none; padding: 10px; border-radius: 10px; cursor: pointer; color: var(--text-dim); font-weight: 600; }
.tabs button.on { background: var(--bg-700); color: var(--cream); }
.row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hint-box { font-size: 13px; color: var(--text-dim); background: rgba(255, 255, 255, 0.04); padding: 10px 12px; border-radius: 10px; margin: 0 0 16px; line-height: 1.5; }
.warn { color: #ffcf9a; line-height: 1.6; }
.err { color: #ff9c8f; font-size: 13px; }
</style>
