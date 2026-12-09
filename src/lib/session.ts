// 현재 기기의 로그인 · 참여 상태 (앱 전체에서 하나만 쓴다)
import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth'
import { computed, reactive } from 'vue'
import {
  closeAdminSession,
  openAdminSession,
  subscribeIsAdmin,
  subscribeMember,
  subscribeMyMemberId,
  subscribeMyViewer,
  subscribeSettings,
} from './api'
import { auth, USE_EMULATOR } from './firebase'
import { DEFAULT_SETTINGS, type Member, type Settings } from './types'

interface State {
  authReady: boolean
  uid: string | null
  isAdmin: boolean
  memberId: string | null
  member: Member | null
  viewer: { via: string; code?: string } | null
  /** uid 에 딸린 구독(admin · member · viewer)이 한 번씩 응답했는지 */
  profileReady: boolean
  settings: Settings
  settingsReady: boolean
}

export const session = reactive<State>({
  authReady: false,
  uid: null,
  isAdmin: false,
  memberId: null,
  member: null,
  viewer: null,
  profileReady: false,
  settings: { ...DEFAULT_SETTINGS },
  settingsReady: false,
})

/** 선물 보기: 사이트에 들어온 누구나 (익명 로그인만 되면). 쓰기는 참여자만 */
export const canView = computed(() => !!session.uid)

let unsubs: (() => void)[] = []
let unsubMember: (() => void) | null = null
let started = false
let readyResolvers: (() => void)[] = []

function bindUser(user: User | null) {
  unsubs.forEach((u) => u())
  unsubs = []
  unsubMember?.()
  unsubMember = null
  session.uid = user?.uid ?? null
  session.isAdmin = false
  session.memberId = null
  session.member = null
  session.viewer = null
  session.profileReady = false
  if (!user) return

  const pending = new Set(['admin', 'member', 'viewer'])
  const done = (k: string) => {
    pending.delete(k)
    if (!pending.size && !session.profileReady) {
      session.profileReady = true
      readyResolvers.forEach((r) => r())
      readyResolvers = []
    }
  }

  unsubs.push(
    subscribeIsAdmin(user.uid, (v) => {
      session.isAdmin = v
      done('admin')
    }),
    subscribeMyViewer(user.uid, (v) => {
      session.viewer = v
      done('viewer')
    }),
    subscribeMyMemberId(user.uid, (mid) => {
      session.memberId = mid
      unsubMember?.()
      unsubMember = null
      if (!mid) {
        session.member = null
        done('member')
        return
      }
      unsubMember = subscribeMember(mid, (m) => {
        session.member = m
        done('member')
      })
    }),
  )
}

/** 앱 시작 시 한 번. 로그인이 없으면 익명 로그인한다 */
export function startSession() {
  if (started) return
  started = true
  subscribeSettings((s) => {
    session.settings = s
    session.settingsReady = true
  })
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      session.authReady = false
      await signInAnonymously(auth)
      return
    }
    bindUser(user)
    session.authReady = true
  })
}

/** 로그인과 내 참여 정보가 준비될 때까지 기다린다 (라우터 가드용) */
export function whenProfileReady(): Promise<void> {
  if (session.profileReady) return Promise.resolve()
  return new Promise((r) => readyResolvers.push(r))
}

/** 어드민 비밀번호 확인. 틀리면 규칙이 거부해서 예외가 난다 (참여자 정보는 그대로 유지) */
export async function adminSignIn(password: string) {
  if (!session.uid) throw new Error('NO_SESSION')
  await openAdminSession(session.uid, password)
}

export async function adminSignOut() {
  if (import.meta.env.DEV) sessionStorage.setItem('dev-admin-off', '1')
  if (session.uid) await closeAdminSession(session.uid)
}

/**
 * 로컬 개발 서버(npm run dev)에서만: 어드민 화면에 비밀번호 없이 바로 들어간다.
 * 비밀번호는 .env.local 의 VITE_DEV_ADMIN_PASSWORD, 없으면 에뮬레이터 데모 비밀번호(npm run seed).
 * 운영 빌드에서는 import.meta.env.DEV 가 false 라 이 코드와 값이 통째로 빠진다.
 */
export async function devAutoAdmin() {
  if (!import.meta.env.DEV) return
  if (session.isAdmin || sessionStorage.getItem('dev-admin-off')) return
  const pw = import.meta.env.VITE_DEV_ADMIN_PASSWORD || (USE_EMULATOR ? 'lumi-admin-1225' : '')
  if (!pw) return
  await whenProfileReady()
  if (session.isAdmin) return
  await adminSignIn(pw).catch(() => console.warn('[dev] 자동 어드민 로그인 실패: VITE_DEV_ADMIN_PASSWORD 를 확인하세요'))
}
