<script setup lang="ts">
import { computed, ref } from 'vue'
import { deleteMember } from '../../lib/api'
import { useAdminStore } from '../../lib/adminStore'
import { dateTime } from '../../lib/format'
import { toast } from '../../lib/toast'
import type { Member } from '../../lib/types'

const { members, privates, owners } = useAdminStore()
const q = ref('')
const giftCount = computed(() => {
  const c: Record<string, number> = {}
  for (const o of Object.values(owners.value)) c[o.memberId] = (c[o.memberId] ?? 0) + 1
  return c
})
const list = computed(() => {
  const t = q.value.trim().toLowerCase()
  return members.value.filter((m) => !t || m.nickname.toLowerCase().includes(t) || privates.value[m.id]?.realName.toLowerCase().includes(t))
})
const showPin = ref(false)

async function remove(m: Member) {
  if (!confirm(`'${m.nickname}' 참여자를 삭제할까요?\n이 사람이 건 선물은 남아요 (선물 탭에서 따로 삭제).`)) return
  try {
    await deleteMember(m)
    toast('삭제했어요', 'ok')
  } catch {
    toast('삭제하지 못했어요', 'error')
  }
}
</script>

<template>
  <section>
    <div class="row between bar">
      <p class="muted">참여자 <strong>{{ members.length }}명</strong></p>
      <div class="row">
        <label class="toggle small"><input v-model="showPin" type="checkbox" /> PIN 보기</label>
        <input v-model="q" class="input input-sm" type="search" placeholder="닉네임 · 실명" />
      </div>
    </div>
    <div class="card table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>실명</th>
            <th>닉네임</th>
            <th class="num">건 선물</th>
            <th>PIN</th>
            <th>참여 시각</th>
            <th>초대 코드</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in list" :key="m.id">
            <td><strong>{{ privates[m.id]?.realName ?? '—' }}</strong></td>
            <td>{{ m.nickname }}</td>
            <td class="num">{{ giftCount[m.id] ?? 0 }}</td>
            <td class="code">{{ showPin ? privates[m.id]?.pin : '••••' }}</td>
            <td class="muted">{{ dateTime(m.joinedAt) }}</td>
            <td class="code">{{ m.inviteCode }}</td>
            <td><button class="btn btn-danger btn-sm" @click="remove(m)">삭제</button></td>
          </tr>
          <tr v-if="!list.length">
            <td colspan="7" class="muted center">아직 참여자가 없어요</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="muted tip">PIN 을 잊은 사람은 여기서 확인해 알려 주면 돼요.</p>
  </section>
</template>

<style scoped>
.bar { margin-bottom: 12px; }
.bar p { margin: 0; }
.small { font-size: 14px; }
.tip { font-size: 13px; margin-top: 10px; }
</style>
