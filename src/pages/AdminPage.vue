<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import BudgetTab from '../components/admin/BudgetTab.vue'
import DrawTab from '../components/admin/DrawTab.vue'
import GiftsTab from '../components/admin/GiftsTab.vue'
import LinksTab from '../components/admin/LinksTab.vue'
import MembersTab from '../components/admin/MembersTab.vue'
import SettingsTab from '../components/admin/SettingsTab.vue'
import { adminSignIn, adminSignOut, devAdminPassword, devAutoAdmin, devRememberAdminPassword, session } from '../lib/session'
import { toast } from '../lib/toast'

const password = ref('')
// 로컬 개발 서버에서만: 비밀번호 입력 없이 자동으로 들어가는 동안 입력창 대신 '확인하는 중' 을 보여 준다
const autoTrying = ref(import.meta.env.DEV && !!devAdminPassword() && !sessionStorage.getItem('dev-admin-off'))
devAutoAdmin().finally(() => (autoTrying.value = false))
const busy = ref(false)
const error = ref('')

async function login() {
  if (!password.value) return
  if (import.meta.env.DEV) sessionStorage.removeItem('dev-admin-off')
  busy.value = true
  error.value = ''
  try {
    await adminSignIn(password.value)
    devRememberAdminPassword(password.value)
    password.value = ''
  } catch {
    error.value = '비밀번호가 맞지 않아요'
    password.value = ''
  } finally {
    busy.value = false
  }
}

async function logout() {
  await adminSignOut()
  toast('로그아웃했어요')
}

const TABS: { key: string; label: string; comp: Component }[] = [
  { key: 'gifts', label: '선물', comp: GiftsTab },
  { key: 'members', label: '참여자', comp: MembersTab },
  { key: 'links', label: '초대 · TV 링크', comp: LinksTab },
  { key: 'settings', label: '설정', comp: SettingsTab },
  { key: 'budget', label: '예산', comp: BudgetTab },
  { key: 'draw', label: '추첨', comp: DrawTab },
]
const tab = ref(TABS[0].key)
const current = computed(() => TABS.find((t) => t.key === tab.value)!.comp)
</script>

<template>
  <main class="page admin">
    <template v-if="!session.profileReady || (autoTrying && !session.isAdmin)">
      <p class="muted center">확인하는 중…</p>
    </template>

    <template v-else-if="!session.isAdmin">
      <div class="login card">
        <h1 class="page-title">🔐 관리자</h1>
        <form @submit.prevent="login">
          <p class="muted small">공유받은 관리자 비밀번호를 입력해 주세요.</p>
          <input v-model="password" class="input" type="password" autocomplete="current-password" placeholder="비밀번호" autofocus />
          <p v-if="error" class="err">{{ error }}</p>
          <button class="btn btn-primary btn-block" :disabled="busy || !password">{{ busy ? '확인 중…' : '들어가기' }}</button>
          <p class="muted tiny">이 기기에서 참여 중이어도 그대로 유지돼요. 로그아웃하면 관리자 권한만 사라져요.</p>
        </form>
      </div>
    </template>

    <template v-else>
      <div class="row between head">
        <h1 class="page-title">관리자</h1>
        <div class="row">
          <RouterLink to="/" class="btn btn-ghost btn-sm">트리 보기</RouterLink>
          <button class="btn btn-ghost btn-sm" @click="logout">로그아웃</button>
        </div>
      </div>
      <nav class="tabs" role="tablist">
        <button
          v-for="t in TABS"
          :key="t.key"
          role="tab"
          :aria-selected="tab === t.key"
          :class="{ on: tab === t.key }"
          @click="tab = t.key"
        >
          {{ t.label }}
        </button>
      </nav>
      <KeepAlive>
        <component :is="current" />
      </KeepAlive>
    </template>
  </main>
</template>

<style scoped>
.admin { width: min(100%, 1100px); }
.login { width: min(100%, 400px); margin: 40px auto; }
.login form { display: flex; flex-direction: column; gap: 12px; }
.small { font-size: 14px; margin: 0; }
.tiny { font-size: 12px; line-height: 1.6; margin: 4px 0 0; }
.err { color: #ff9c8f; margin: 0; font-size: 14px; }
.head { margin-bottom: 10px; }
.tabs {
  display: flex;
  gap: 4px;
  padding: 5px;
  margin-bottom: 18px;
  border-radius: 14px;
  background: rgba(6, 12, 28, 0.6);
  overflow-x: auto;
}
.tabs button {
  border: 0;
  background: none;
  padding: 9px 14px;
  border-radius: 10px;
  cursor: pointer;
  color: var(--text-dim);
  font-weight: 600;
  white-space: nowrap;
}
.tabs button.on { background: var(--bg-700); color: var(--cream); }
</style>
