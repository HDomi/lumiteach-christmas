// Realtime Database 접근은 모두 이 파일을 거친다.
// 경로 구조와 권한은 scripts/build-rules.mjs 와 짝을 이룬다.
import {
  child,
  get,
  off,
  onValue,
  push,
  ref,
  serverTimestamp,
  set,
  update,
  type DataSnapshot,
} from 'firebase/database'
import { db } from './firebase'
import { nicknameKey } from './format'
import {
  DEFAULT_SETTINGS,
  UNLIMITED_SLOTS,
  type BudgetCounts,
  type Display,
  type Gift,
  type GiftInput,
  type GiftOwner,
  type Invite,
  type Member,
  type MemberPrivate,
  type Settings,
} from './types'

type Unsub = () => void

/** onValue 래퍼. 권한 오류는 콘솔에만 남기고 onError 로 넘긴다 */
function listen(path: string, cb: (snap: DataSnapshot) => void, onError?: (e: Error) => void): Unsub {
  const r = ref(db, path)
  const unsub = onValue(r, cb, (e) => {
    console.warn(`[db] ${path}:`, e.message)
    onError?.(e)
  })
  return () => {
    unsub()
    off(r)
  }
}

const entries = <T>(snap: DataSnapshot, idKey: 'id' | 'code' = 'id'): T[] => {
  const v = snap.val() as Record<string, object> | null
  if (!v) return []
  return Object.entries(v).map(([k, o]) => ({ ...o, [idKey]: k }) as T)
}

export const randomCode = (len = 8) => {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(bytes, (b) => abc[b % abc.length]).join('')
}

/* ───────── 전체 데이터 삭제 ───────── */

/**
 * 관리자 '전체 데이터 삭제'로 비우는 노드. 어드민 비밀번호(config) · 어드민 세션 · 설정은 남긴다
 * (남기지 않으면 지운 사람도 관리자에서 쫓겨나고, 설정의 슬롯 목록이 없어져 소원 등록이 막힌다).
 * 보안 규칙 테스트(tests/rules)의 목록과 같아야 한다.
 */
export const WIPE_PATHS = [
  'gifts', 'giftOwners', 'giftImages', 'memberGifts',
  'members', 'memberPrivate', 'nicknames', 'uidMember', 'viewers', 'claims',
  'invites', 'displays', 'budget', 'draw',
] as const

export async function wipeAllData() {
  await update(ref(db), Object.fromEntries(WIPE_PATHS.map((k) => [k, null])))
}

/* ───────── 설정 ───────── */

export const subscribeSettings = (cb: (s: Settings) => void): Unsub =>
  listen('settings', (snap) => cb({ ...DEFAULT_SETTINGS, ...(snap.val() ?? {}) }))

export async function saveSettings(s: Settings) {
  const max = s.maxPerMember > 0 ? s.maxPerMember : UNLIMITED_SLOTS
  const allowedSlots: Record<string, true> = {}
  for (let i = 1; i <= max; i++) allowedSlots[slotKey(i)] = true
  // 예전에 저장된 행사명(eventTitle)은 이제 코드에 고정이라 저장할 때 지운다
  const { eventTitle: _legacy, ...rest } = s as Settings & { eventTitle?: string }
  await set(ref(db, 'settings'), { ...rest, allowedSlots })
}

export const slotKey = (i: number) => `s${String(i).padStart(2, '0')}`

/* ───────── 내 세션 ───────── */

/**
 * 이 기기가 어드민인지. adminSessions 에 값이 있어도 지금 비밀번호와 같은지는 규칙만 알기 때문에
 * 어드민 전용 경로(budget)를 한 번 읽어 확인한다.
 */
export function subscribeIsAdmin(uid: string, cb: (v: boolean) => void): Unsub {
  let alive = true
  const unsub = listen(
    `adminSessions/${uid}`,
    async (s) => {
      if (!s.exists()) return cb(false)
      const ok = await get(ref(db, 'budget')).then(
        () => true,
        () => false,
      )
      if (alive) cb(ok)
    },
    () => cb(false),
  )
  return () => {
    alive = false
    unsub()
  }
}

/** 비밀번호가 config/adminPassword 와 같아야 규칙이 저장을 허용한다 */
export const openAdminSession = (uid: string, password: string) => set(ref(db, `adminSessions/${uid}`), password)
export const closeAdminSession = (uid: string) => set(ref(db, `adminSessions/${uid}`), null)

export const subscribeMyMemberId = (uid: string, cb: (mid: string | null) => void): Unsub =>
  listen(`uidMember/${uid}`, (s) => cb(s.val()), () => cb(null))

export const subscribeMyViewer = (uid: string, cb: (v: { via: string; code?: string } | null) => void): Unsub =>
  listen(`viewers/${uid}`, (s) => cb(s.val()), () => cb(null))

export const subscribeMember = (mid: string, cb: (m: Member | null) => void): Unsub =>
  listen(`members/${mid}`, (s) => cb(s.exists() ? { ...s.val(), id: mid } : null), () => cb(null))

/* ───────── 초대 · 참여 ───────── */

export async function fetchInvite(code: string): Promise<Invite | null> {
  const s = await get(ref(db, `invites/${code}`))
  return s.exists() ? { ...s.val(), code } : null
}

export const isInviteUsable = (inv: Invite | null) =>
  !!inv && inv.active && (inv.expiresAt === 0 || Date.now() < inv.expiresAt)

export async function isNicknameTaken(nickname: string) {
  const s = await get(ref(db, `nicknames/${nicknameKey(nickname)}`))
  return s.exists()
}

export async function joinWithInvite(p: { uid: string; code: string; realName: string; nickname: string; pin: string }) {
  const mid = push(child(ref(db), 'members')).key!
  await update(ref(db), {
    [`members/${mid}`]: {
      nickname: p.nickname.trim(),
      joinedAt: serverTimestamp(),
      createdBy: p.uid,
      inviteCode: p.code,
    },
    [`memberPrivate/${mid}`]: { realName: p.realName.trim(), pin: p.pin },
    [`nicknames/${nicknameKey(p.nickname.trim())}`]: mid,
    [`uidMember/${p.uid}`]: mid,
    [`viewers/${p.uid}`]: { via: 'invite', code: p.code, at: serverTimestamp() },
  })
  return mid
}

/** 다른 기기에서 닉네임 + PIN 으로 다시 참여. 틀리면 규칙이 거부한다 */
export async function claimMember(p: { uid: string; nickname: string; pin: string }) {
  const s = await get(ref(db, `nicknames/${nicknameKey(p.nickname.trim())}`))
  if (!s.exists()) throw new Error('NICKNAME_NOT_FOUND')
  const mid = s.val() as string
  try {
    await update(ref(db), {
      [`claims/${p.uid}`]: { memberId: mid, pin: p.pin },
      [`uidMember/${p.uid}`]: mid,
      [`viewers/${p.uid}`]: { via: 'claim', at: serverTimestamp() },
    })
  } catch {
    throw new Error('PIN_MISMATCH')
  }
  return mid
}

/** TV 링크가 켜져 있는지 실시간으로 (없는 코드면 false) */
export const watchDisplay = (code: string, cb: (active: boolean) => void): Unsub =>
  listen(`displays/${code}`, (s) => cb(s.child('active').val() === true), () => cb(false))

/* ───────── 선물 ───────── */

export const subscribeGifts = (cb: (g: Gift[]) => void, onError?: (e: Error) => void): Unsub =>
  listen(
    'gifts',
    (snap) => cb(entries<Gift>(snap).sort((a, b) => b.createdAt - a.createdAt)),
    onError,
  )

export async function fetchGiftImage(id: string): Promise<string | null> {
  const s = await get(ref(db, `giftImages/${id}`))
  return s.val()
}

export const subscribeMySlots = (mid: string, cb: (slots: Record<string, string>) => void): Unsub =>
  listen(`memberGifts/${mid}`, (s) => cb(s.val() ?? {}), () => cb({}))

export async function createGift(p: {
  memberId: string
  nickname: string
  input: GiftInput
  usedSlots: Record<string, string>
  settings: Settings
}) {
  const max = p.settings.maxPerMember > 0 ? p.settings.maxPerMember : UNLIMITED_SLOTS
  let slot = ''
  for (let i = 1; i <= max; i++) {
    if (!p.usedSlots[slotKey(i)]) {
      slot = slotKey(i)
      break
    }
  }
  if (!slot) throw new Error('LIMIT_REACHED')

  const id = push(child(ref(db), 'gifts')).key!
  const { input } = p
  const gift: Record<string, unknown> = {
    name: input.name.trim(),
    price: input.price,
    url: input.url.trim(),
    hasImage: !!input.imageData,
    anonymous: input.anonymous,
    ornament: input.ornament,
    createdAt: serverTimestamp(),
    purchased: false,
  }
  if (input.message?.trim()) gift.message = input.message.trim()
  if (input.imageUrl?.trim() && !input.imageData) gift.imageUrl = input.imageUrl.trim()
  if (!input.anonymous) gift.displayName = p.nickname

  const patch: Record<string, unknown> = {
    [`gifts/${id}`]: gift,
    [`giftOwners/${id}`]: { memberId: p.memberId, slot },
    [`memberGifts/${p.memberId}/${slot}`]: id,
  }
  if (input.imageData) patch[`giftImages/${id}`] = input.imageData
  await update(ref(db), patch)
  return id
}

/* ───────── 어드민 ───────── */

export const subscribeGiftOwners = (cb: (m: Record<string, GiftOwner>) => void): Unsub =>
  listen('giftOwners', (s) => cb(s.val() ?? {}))

export const subscribeMembers = (cb: (m: Member[]) => void): Unsub =>
  listen('members', (s) => cb(entries<Member>(s).sort((a, b) => a.joinedAt - b.joinedAt)))

export const subscribeMemberPrivate = (cb: (m: Record<string, MemberPrivate>) => void): Unsub =>
  listen('memberPrivate', (s) => cb(s.val() ?? {}))

export async function updateGift(id: string, patch: Partial<Omit<Gift, 'id'>>) {
  const clean: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) clean[`gifts/${id}/${k}`] = v === undefined ? null : v
  await update(ref(db), clean)
}

export async function deleteGift(id: string, owner?: GiftOwner) {
  const patch: Record<string, null> = {
    [`gifts/${id}`]: null,
    [`giftOwners/${id}`]: null,
    [`giftImages/${id}`]: null,
  }
  if (owner) patch[`memberGifts/${owner.memberId}/${owner.slot}`] = null
  await update(ref(db), patch)
}

/** 참여자 삭제. 그 사람이 건 선물은 남긴다(선물은 따로 삭제) */
export async function deleteMember(m: Member) {
  const patch: Record<string, null> = {
    [`members/${m.id}`]: null,
    [`memberPrivate/${m.id}`]: null,
    [`nicknames/${nicknameKey(m.nickname)}`]: null,
  }
  const uids = await get(ref(db, 'uidMember'))
  uids.forEach((s) => {
    if (s.val() === m.id) {
      patch[`uidMember/${s.key}`] = null
      patch[`viewers/${s.key}`] = null
    }
  })
  await update(ref(db), patch)
}

export const subscribeInvites = (cb: (v: Invite[]) => void): Unsub =>
  listen('invites', (s) => cb(entries<Invite>(s, 'code').sort((a, b) => b.createdAt - a.createdAt)))

export const subscribeDisplays = (cb: (v: Display[]) => void): Unsub =>
  listen('displays', (s) => cb(entries<Display>(s, 'code').sort((a, b) => b.createdAt - a.createdAt)))

export async function createInvite(label: string, expiresAt: number) {
  const code = randomCode()
  await set(ref(db, `invites/${code}`), { active: true, createdAt: serverTimestamp(), expiresAt, label })
  return code
}
export const setInviteActive = (code: string, active: boolean) => set(ref(db, `invites/${code}/active`), active)
/** 초대 링크 여러 개를 한 번에 지운다 (새 링크로 바꾸거나 예전 링크를 정리할 때) */
export const deleteInvites = (codes: string[]) =>
  update(ref(db), Object.fromEntries(codes.map((c) => [`invites/${c}`, null])))

export async function createDisplay(label: string) {
  const code = randomCode(10)
  await set(ref(db, `displays/${code}`), { active: true, createdAt: serverTimestamp(), label })
  return code
}
export const setDisplayActive = (code: string, active: boolean) => set(ref(db, `displays/${code}/active`), active)
export const deleteDisplays = (codes: string[]) =>
  update(ref(db), Object.fromEntries(codes.map((c) => [`displays/${c}`, null])))

export const subscribeBudget = (cb: (c: Partial<BudgetCounts>) => void): Unsub =>
  listen('budget/counts', (s) => cb(s.val() ?? {}))
export const saveBudget = (c: BudgetCounts) => set(ref(db, 'budget/counts'), c)

/* ───────── 추첨 ───────── */

export interface DrawParticipant {
  id: string
  name: string
  memberId?: string
  createdAt: number
}
export interface DrawResult {
  giftId: string
  participantId: string
  drawnAt: number
  round: number
}
export interface DrawCurrent {
  round: number
  giftId: string
  participantId: string
  /** spinning: 연출 중, revealed: 공개됨 */
  phase: 'spinning' | 'revealed'
  at: number
}
export interface DrawState {
  participants: DrawParticipant[]
  results: DrawResult[]
  current: DrawCurrent | null
}

export const subscribeDraw = (cb: (d: DrawState) => void, onError?: (e: Error) => void): Unsub =>
  listen(
    'draw',
    (s) => {
      const v = s.val() ?? {}
      const participants = Object.entries((v.participants ?? {}) as Record<string, Omit<DrawParticipant, 'id'>>)
        .map(([id, o]) => ({ ...o, id }))
        .sort((a, b) => a.createdAt - b.createdAt)
      const results = Object.entries((v.results ?? {}) as Record<string, Omit<DrawResult, 'giftId'>>)
        .map(([giftId, o]) => ({ ...o, giftId }))
        .sort((a, b) => a.round - b.round)
      cb({ participants, results, current: v.current ?? null })
    },
    onError,
  )

export async function addParticipants(list: { name: string; memberId?: string }[]) {
  const patch: Record<string, unknown> = {}
  for (const p of list) {
    const id = push(child(ref(db), 'draw/participants')).key!
    patch[`draw/participants/${id}`] = { name: p.name, ...(p.memberId ? { memberId: p.memberId } : {}), createdAt: Date.now() }
  }
  if (Object.keys(patch).length) await update(ref(db), patch)
}

export const removeParticipant = (id: string) => set(ref(db, `draw/participants/${id}`), null)

const pick = <T>(arr: T[]): T => arr[crypto.getRandomValues(new Uint32Array(1))[0] % arr.length]

/** 아직 안 뽑힌 참여자 한 명과 아직 안 나간 구매 확정 선물 하나를 무작위로 짝짓는다 */
export async function drawNext(state: DrawState, purchasedGiftIds: string[]) {
  const usedGifts = new Set(state.results.map((r) => r.giftId))
  const winners = new Set(state.results.map((r) => r.participantId))
  const people = state.participants.filter((p) => !winners.has(p.id))
  const gifts = purchasedGiftIds.filter((g) => !usedGifts.has(g))
  if (!people.length) throw new Error('NO_PARTICIPANT')
  if (!gifts.length) throw new Error('NO_GIFT')
  const participant = pick(people)
  const giftId = pick(gifts)
  const round = state.results.length + 1
  const now = Date.now()
  await update(ref(db), {
    [`draw/results/${giftId}`]: { participantId: participant.id, drawnAt: now, round },
    [`draw/winners/${participant.id}`]: giftId,
    'draw/current': { round, giftId, participantId: participant.id, phase: 'spinning', at: now },
  })
}

export const revealCurrent = () => set(ref(db, 'draw/current/phase'), 'revealed')
export const clearCurrent = () => set(ref(db, 'draw/current'), null)

export async function resetDraw() {
  await update(ref(db), { 'draw/results': null, 'draw/winners': null, 'draw/current': null })
}
