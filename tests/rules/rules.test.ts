// 보안 규칙 테스트.  실행: npm run test:rules  (에뮬레이터를 띄워 실행하고 끝나면 내린다)
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const TS = { '.sv': 'timestamp' }
let env: RulesTestEnvironment

const db = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database()

const slots = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${String(i + 1).padStart(2, '0')}`, true]))

const baseSettings = {
  registrationOpen: true,
  deadline: 0,
  eventDate: 0,
  priceCap: 50000,
  maxPerMember: 2,
  allowedSlots: slots(2),
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-lumi-wish',
    database: { rules: readFileSync('database.rules.json', 'utf8'), host: '127.0.0.1', port: 9000 },
  })
})
afterAll(() => env.cleanup())

beforeEach(async () => {
  await env.clearDatabase()
  await env.withSecurityRulesDisabled(async (ctx) => {
    await ctx.database().ref().set({
      config: { adminPassword: 'secret-1225' },
      adminSessions: { admin: 'secret-1225' },
      settings: baseSettings,
      invites: {
        INV1: { active: true, createdAt: 1, expiresAt: 0 },
        OFF: { active: false, createdAt: 1, expiresAt: 0 },
        OLD: { active: true, createdAt: 1, expiresAt: 1000 },
      },
      displays: { TV1: { active: true, createdAt: 1 } },
    })
  })
})

function joinPatch(uid: string, mid: string, nickname: string, code = 'INV1', pin = '1234') {
  return {
    [`members/${mid}`]: { nickname, joinedAt: TS, createdBy: uid, ornament: { shape: 'bell', color: 'gold' } },
    [`memberPrivate/${mid}`]: { realName: '홍길동', pin },
    [`nicknames/${nickname.toLowerCase().replaceAll(' ', '')}`]: mid,
    [`uidMember/${uid}`]: mid,
    [`viewers/${uid}`]: { via: 'invite', code, at: TS },
  }
}

const join = (uid: string, mid: string, nickname: string, code?: string) =>
  db(uid).ref().update(joinPatch(uid, mid, nickname, code))

function giftPatch(mid: string, gid: string, slot: string, over: Record<string, unknown> = {}) {
  return {
    [`gifts/${gid}`]: {
      name: '무선 충전기',
      price: 29900,
      url: 'https://www.coupang.com/vp/products/1',
      hasImage: false,
      anonymous: false,
      displayName: '루미',
      ornament: { shape: 'ball', color: 'red' },
      createdAt: TS,
      purchased: false,
      ...over,
    },
    [`giftOwners/${gid}`]: { memberId: mid, slot },
    [`memberGifts/${mid}/${slot}`]: gid,
  }
}

describe('읽기 권한', () => {
  it('사이트에 들어온 사람(익명 로그인)은 누구나 선물 · 추첨 결과를 본다', async () => {
    await assertSucceeds(db('stranger').ref('gifts').once('value'))
    await assertSucceeds(db('stranger').ref('giftImages').once('value'))
    await assertSucceeds(db('stranger').ref('draw').once('value'))
  })
  it('로그인 없는 직접 요청은 못 읽는다', async () => {
    await assertFails(db(null).ref('gifts').once('value'))
  })
  it('등록자 연결 · 참여자 목록은 어드민만 본다', async () => {
    await join('u1', 'm1', '루미')
    await assertFails(db('stranger').ref('giftOwners').once('value'))
    await assertFails(db('stranger').ref('members').once('value'))
    await assertSucceeds(db('admin').ref('giftOwners').once('value'))
  })
  it('설정은 누구나 읽는다 (안내 화면용)', async () => {
    await assertSucceeds(db(null).ref('settings').once('value'))
  })
  it('실명 · PIN 은 어드민만 읽는다', async () => {
    await join('u1', 'm1', '루미')
    await assertFails(db('u1').ref('memberPrivate/m1').once('value'))
    await assertSucceeds(db('admin').ref('memberPrivate').once('value'))
  })
})

describe('초대 링크로 참여', () => {
  it('유효한 초대 코드로 참여할 수 있다', async () => {
    await assertSucceeds(join('u1', 'm1', '루미'))
  })
  it('초대 없이는 선물을 걸 수 없다', async () => {
    await assertFails(db('stranger').ref().update(giftPatch('m1', 'g1', 's01')))
  })
  it('꺼졌거나 만료된 초대 코드로는 참여할 수 없다', async () => {
    await assertFails(join('u1', 'm1', '루미', 'OFF'))
    await assertFails(join('u2', 'm2', '루미2', 'OLD'))
    await assertFails(join('u3', 'm3', '루미3', 'NOPE'))
  })
  it('참여자에는 초대 코드를 남기지 않고, 초대 기록(viewers) 없이는 참여할 수 없다', async () => {
    const { [`viewers/u1`]: _viewer, ...noViewer } = joinPatch('u1', 'm1', '루미')
    await assertFails(db('u1').ref().update(noViewer))
    const withCode = joinPatch('u2', 'm2', '루미2')
    ;(withCode['members/m2'] as Record<string, unknown>).inviteCode = 'INV1'
    await assertFails(db('u2').ref().update(withCode))
  })
  it('닉네임은 대소문자 · 공백이 달라도 중복으로 본다', async () => {
    await assertSucceeds(join('u1', 'm1', 'Lumi Kim'))
    await assertFails(join('u2', 'm2', 'lumikim'))
  })
  it('한 기기는 한 번만 참여한다', async () => {
    await assertSucceeds(join('u1', 'm1', '루미'))
    await assertFails(join('u1', 'm2', '다른닉'))
  })
  it('PIN 4자리 숫자가 아니면 거부한다', async () => {
    const p = joinPatch('u1', 'm1', '루미', 'INV1', '12a4')
    await assertFails(db('u1').ref().update(p))
  })
})

describe('다른 기기에서 다시 참여 (닉네임 + PIN)', () => {
  it('PIN 이 맞으면 성공, 틀리면 실패', async () => {
    await join('u1', 'm1', '루미')
    const claim = (uid: string, pin: string) =>
      db(uid).ref().update({
        [`claims/${uid}`]: { memberId: 'm1', pin },
        [`uidMember/${uid}`]: 'm1',
        [`viewers/${uid}`]: { via: 'claim', at: TS },
      })
    await assertFails(claim('phone', '0000'))
    await assertSucceeds(claim('phone', '1234'))
    await assertSucceeds(db('phone').ref('gifts').once('value'))
  })
})

describe('TV 링크', () => {
  it('TV 링크 켜짐 여부는 누구나 확인할 수 있고, 바꾸는 건 어드민만', async () => {
    await assertSucceeds(db('tv').ref('displays/TV1').once('value'))
    await assertFails(db('tv').ref('displays/TV1/active').set(false))
    await assertSucceeds(db('admin').ref('displays/TV1/active').set(false))
  })
  it('TV 로는 선물을 걸 수 없다', async () => {
    await db('tv').ref('viewers/tv').set({ via: 'display', code: 'TV1', at: TS })
    await assertFails(db('tv').ref().update(giftPatch('m1', 'g1', 's01')))
  })
})

describe('선물 등록', () => {
  beforeEach(async () => {
    await join('u1', 'm1', '루미')
    await join('u2', 'm2', '친구')
  })
  it('정상 등록', async () => {
    await assertSucceeds(db('u1').ref().update(giftPatch('m1', 'g1', 's01')))
  })
  it('익명이면 표시 이름이 없어야 한다', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { anonymous: true })))
    await assertSucceeds(
      db('u1').ref().update(giftPatch('m1', 'g1', 's01', { anonymous: true, displayName: null })),
    )
  })
  it('다른 사람 닉네임으로 표시할 수 없다', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { displayName: '친구' })))
  })
  it('다른 사람 명의로 등록할 수 없다', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m2', 'g1', 's01', { displayName: '친구' })))
  })
  it('가격 상한을 넘으면 거부', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { price: 50001 })))
  })
  it('http/https 가 아닌 링크는 거부', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { url: 'javascript:alert(1)' })))
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { url: 'ftp://x.com' })))
  })
  it('1인당 개수(2개)를 넘으면 거부', async () => {
    await assertSucceeds(db('u1').ref().update(giftPatch('m1', 'g1', 's01')))
    await assertSucceeds(db('u1').ref().update(giftPatch('m1', 'g2', 's02')))
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g3', 's03')))
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g3', 's01'))) // 쓴 슬롯 재사용 불가
  })
  it('등록을 닫으면 거부', async () => {
    await db('admin').ref('settings/registrationOpen').set(false)
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01')))
  })
  it('마감이 지나면 거부', async () => {
    await db('admin').ref('settings/deadline').set(1000)
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01')))
  })
  it('처음부터 구매 확정으로 등록할 수 없다', async () => {
    await assertFails(db('u1').ref().update(giftPatch('m1', 'g1', 's01', { purchased: true })))
  })
  it('이미지는 내 선물에만, data URL 로만 붙일 수 있다', async () => {
    const p = { ...giftPatch('m1', 'g1', 's01', { hasImage: true }), 'giftImages/g1': 'data:image/webp;base64,AAAA' }
    await assertSucceeds(db('u1').ref().update(p))
    await assertFails(db('u2').ref('giftImages/g1').set('data:image/webp;base64,BBBB'))
  })
})

describe('수정 · 삭제', () => {
  beforeEach(async () => {
    await join('u1', 'm1', '루미')
    await db('u1').ref().update(giftPatch('m1', 'g1', 's01'))
  })
  it('참여자는 선물을 고치거나 지울 수 없다', async () => {
    await assertFails(db('u1').ref('gifts/g1/price').set(1))
    await assertFails(db('u1').ref('gifts/g1').remove())
  })
  it('어드민은 구매 확정 · 삭제할 수 있다', async () => {
    await assertSucceeds(db('admin').ref('gifts/g1').update({ purchased: true, purchasedPrice: 28000 }))
    await assertSucceeds(
      db('admin').ref().update({ 'gifts/g1': null, 'giftOwners/g1': null, 'memberGifts/m1/s01': null }),
    )
  })
  it('일반 사용자는 설정을 못 바꾼다', async () => {
    await assertFails(db('u1').ref('settings/priceCap').set(0))
  })
})

describe('어드민 비밀번호', () => {
  it('비밀번호는 아무도 읽을 수 없다', async () => {
    await assertFails(db('admin').ref('config').once('value'))
    await assertFails(db(null).ref('config/adminPassword').once('value'))
  })
  it('틀린 비밀번호로는 어드민이 될 수 없고, 맞으면 된다', async () => {
    await assertFails(db('u9').ref('adminSessions/u9').set('wrong-pass'))
    await assertFails(db('u9').ref('budget').once('value'))
    await assertSucceeds(db('u9').ref('adminSessions/u9').set('secret-1225'))
    await assertSucceeds(db('u9').ref('budget').once('value'))
  })
  it('남의 기기 세션은 쓸 수 없다', async () => {
    await assertFails(db('u9').ref('adminSessions/other').set('secret-1225'))
  })
  it('비밀번호를 바꾸면 기존 어드민 기기도 권한을 잃는다', async () => {
    await assertSucceeds(db('admin').ref('budget').once('value'))
    await env.withSecurityRulesDisabled((ctx) => ctx.database().ref('config/adminPassword').set('changed-9999'))
    await assertFails(db('admin').ref('budget').once('value'))
  })
  it('로그아웃(세션 삭제)은 언제나 된다', async () => {
    await assertSucceeds(db('admin').ref('adminSessions/admin').remove())
    await assertFails(db('admin').ref('budget').once('value'))
  })
  it('비밀번호가 설정되지 않았으면 아무도 어드민이 아니다', async () => {
    await env.withSecurityRulesDisabled((ctx) => ctx.database().ref('config').remove())
    await assertFails(db('admin').ref('budget').once('value'))
    await assertFails(db('u9').ref('adminSessions/u9').set(''))
  })
})

describe('추첨', () => {
  it('추첨 무대는 어드민만 열고, 누구나 본다', async () => {
    await join('u1', 'm1', '루미')
    await assertFails(db('u1').ref('draw/stage').set({ phase: 'lineup', at: 1 }))
    await assertFails(db('stranger').ref('draw/stage').set({ phase: 'lineup', at: 1 }))
    await assertSucceeds(db('admin').ref('draw/stage').set({ phase: 'lineup', at: 1 }))
    await assertFails(db('admin').ref('draw/stage').set({ phase: 'nope', at: 1 }))
    await assertFails(db('admin').ref('draw/results/g1').set({ participantId: 'p1' }))
    await assertSucceeds(db('admin').ref('draw').remove())
    await assertSucceeds(db('u1').ref('draw').once('value'))
  })
  it('레이스가 끝나면 TV(익명)가 추첨 완료를 한 번만 적는다', async () => {
    const TS = { '.sv': 'timestamp' }
    await assertFails(db('stranger').ref('draw/stage/doneAt').set(TS))
    await assertSucceeds(db('admin').ref('draw/stage').set({ phase: 'lineup', at: 1 }))
    await assertFails(db('stranger').ref('draw/stage/doneAt').set(123))
    await assertSucceeds(db('stranger').ref('draw/stage/doneAt').set(TS))
    await assertFails(db('stranger').ref('draw/stage/doneAt').set(TS))
    await assertFails(db('stranger').ref('draw/stage/doneAt').remove())
    await assertFails(db('stranger').ref('draw/stage/phase').set('lineup'))
  })
})

describe('전체 데이터 삭제', () => {
  // src/lib/api.ts 의 WIPE_PATHS 와 같아야 한다
  const WIPE = ['gifts', 'giftOwners', 'giftImages', 'memberGifts', 'members', 'memberPrivate', 'nicknames', 'uidMember', 'viewers', 'claims', 'invites', 'displays', 'budget', 'draw']
  const wipe = Object.fromEntries(WIPE.map((k) => [k, null]))
  beforeEach(async () => {
    await join('u1', 'm1', '루미')
    await db('u1').ref().update(giftPatch('m1', 'g1', 's01'))
    await db('u1').ref('claims/u1').set({ memberId: 'm1', pin: '1234' })
  })
  it('어드민은 한 번에 모두 비울 수 있고, 비밀번호 · 세션 · 설정은 남는다', async () => {
    await assertSucceeds(db('admin').ref().update(wipe))
    await env.withSecurityRulesDisabled(async (ctx) => {
      const v = (await ctx.database().ref().once('value')).val()
      expect(Object.keys(v).sort()).toEqual(['adminSessions', 'config', 'settings'])
    })
  })
  it('참여자는 비울 수 없다', async () => {
    await assertFails(db('u1').ref().update(wipe))
    await assertFails(db('u1').ref('gifts').remove())
  })
  it('어드민도 노드를 통째로 덮어쓸 수는 없다', async () => {
    await assertFails(db('admin').ref('claims').set({ x: { memberId: 'm1', pin: '0000' } }))
    await assertFails(db('admin').ref('memberGifts').set({ m9: { s01: 'g9' } }))
  })
})
