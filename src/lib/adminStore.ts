// 어드민 화면용 구독 (관리자일 때만 붙는다)
import { computed, ref, watch } from 'vue'
import {
  subscribeDisplays,
  subscribeGiftOwners,
  subscribeInvites,
  subscribeMemberPrivate,
  subscribeMembers,
} from './api'
import { session } from './session'
import type { Display, GiftOwner, Invite, Member, MemberPrivate } from './types'

export const members = ref<Member[]>([])
export const privates = ref<Record<string, MemberPrivate>>({})
export const owners = ref<Record<string, GiftOwner>>({})
export const invites = ref<Invite[]>([])
export const displays = ref<Display[]>([])

let unsubs: (() => void)[] = []
let started = false

export function useAdminStore() {
  if (!started) {
    started = true
    watch(
      () => session.isAdmin,
      (ok) => {
        unsubs.forEach((u) => u())
        unsubs = []
        if (!ok) return
        unsubs.push(
          subscribeMembers((v) => (members.value = v)),
          subscribeMemberPrivate((v) => (privates.value = v)),
          subscribeGiftOwners((v) => (owners.value = v)),
          subscribeInvites((v) => (invites.value = v)),
          subscribeDisplays((v) => (displays.value = v)),
        )
      },
      { immediate: true },
    )
  }
  const memberById = computed(() => Object.fromEntries(members.value.map((m) => [m.id, m])))
  /** 선물 id → 등록자 (닉네임 · 실명) */
  const ownerOf = (giftId: string) => {
    const o = owners.value[giftId]
    if (!o) return null
    return {
      memberId: o.memberId,
      nickname: memberById.value[o.memberId]?.nickname ?? '(삭제된 참여자)',
      realName: privates.value[o.memberId]?.realName ?? '',
      owner: o,
    }
  }
  return { members, privates, owners, invites, displays, memberById, ownerOf }
}
