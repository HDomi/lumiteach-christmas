// 일회성: 운영 DB 에 시연용 참여자 30명 + 소원 30개 (새 형식: 오너먼트는 참여자 것, 선물에 복사)
// 실행: node scripts/seed-demo.mjs   (.env.local 의 Firebase 구성값 · VITE_DEV_ADMIN_PASSWORD 사용)
//       node scripts/seed-demo.mjs --backfill   참여자 오너먼트(members/{id}/ornament)를 그 사람 선물의 오너먼트로 채운다
//       node scripts/seed-demo.mjs --trim 15   참여자 + 소원을 15쌍 지운다 (가격 순으로 하나 건너 하나씩, 가격 폭 유지)
//       (보안 규칙이 배포되기 전에는 참여자 오너먼트를 못 써서, 규칙 배포 후 한 번 돌린다)
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { get, getDatabase, push, ref, set, update, child } from 'firebase/database'

const env = Object.fromEntries(
  readFileSync(new URL('../.env.local', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '')]),
)
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: env.VITE_FIREBASE_DATABASE_URL,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
})
const db = getDatabase(app)
const { user } = await signInAnonymously(getAuth(app))
await set(ref(db, `adminSessions/${user.uid}`), env.VITE_DEV_ADMIN_PASSWORD)
const done = async (code) => {
  await set(ref(db, `adminSessions/${user.uid}`), null).catch(() => {})
  process.exit(code)
}
process.on('unhandledRejection', (e) => {
  console.error(e?.message ?? e)
  done(1)
})

/** 참여자 오너먼트를 선물 오너먼트로 채운다. 규칙이 아직 옛 버전이면 false */
async function backfill() {
  const [owners, gs] = await Promise.all([get(ref(db, 'giftOwners')), get(ref(db, 'gifts'))])
  const p = {}
  for (const [gid, o] of Object.entries(owners.val() ?? {})) {
    const orn = gs.val()?.[gid]?.ornament
    if (orn && o.memberId) p[`members/${o.memberId}/ornament`] = orn
  }
  try {
    await update(ref(db), p)
    console.log(`참여자 오너먼트 ${Object.keys(p).length}개를 채웠어요`)
    return true
  } catch {
    console.log('참여자 오너먼트는 아직 못 써요 (새 보안 규칙 배포 후 --backfill 로 다시)')
    return false
  }
}
if (process.argv.includes('--backfill')) await done((await backfill()) ? 0 : 1)

const trimAt = process.argv.indexOf('--trim')
if (trimAt > 0) {
  const n = Number(process.argv[trimAt + 1])
  const [gs, owners, mem] = await Promise.all(['gifts', 'giftOwners', 'members'].map((p) => get(ref(db, p))))
  const list = Object.entries(gs.val() ?? {})
    .map(([id, g]) => ({ id, ...g }))
    .sort((a, b) => (b.purchasedPrice ?? b.price) - (a.purchasedPrice ?? a.price))
  // 2등 · 4등 · 6등 … 순으로 고르고, 모자라면 뒤에서부터 채운다
  const pick = [...list.filter((_, i) => i % 2 === 1), ...list.filter((_, i) => i % 2 === 0).reverse()].slice(0, n)
  const p = {}
  for (const g of pick) {
    const o = owners.val()?.[g.id]
    p[`gifts/${g.id}`] = null
    p[`giftOwners/${g.id}`] = null
    p[`giftImages/${g.id}`] = null
    if (o?.memberId) {
      const m = mem.val()?.[o.memberId]
      if (o.slot) p[`memberGifts/${o.memberId}/${o.slot}`] = null
      p[`members/${o.memberId}`] = null
      p[`memberPrivate/${o.memberId}`] = null
      if (m?.nickname) p[`nicknames/${m.nickname.toLowerCase().replaceAll(' ', '')}`] = null
    }
  }
  await update(ref(db), p)
  console.log(`${pick.length}쌍을 지웠어요: ${pick.map((g) => g.name).join(', ')}`)
  console.log(`남은 소원 ${list.length - pick.length}개`)
  await done(0)
}

const [members, gifts, settings] = await Promise.all(['members', 'gifts', 'settings'].map((p) => get(ref(db, p))))
const nMembers = members.size ?? Object.keys(members.val() ?? {}).length
const nGifts = gifts.size ?? Object.keys(gifts.val() ?? {}).length
console.log(`현재 참여자 ${nMembers}명, 소원 ${nGifts}개`)
if (nMembers || nGifts) {
  console.log('이미 데이터가 있어 넣지 않았어요 (겹치지 않게)')
  await done(1)
}
const cap = settings.val()?.priceCap ?? 0

// [실명, 닉네임, 선물, 가격, 메시지?]
const PEOPLE = [
  ['김민준', '눈사람', '애플 에어팟 4', 49000, '출퇴근길 노이즈캔슬링이 절실해요'],
  ['이서연', '루돌프코', '다이슨 에어랩 브러시', 47500],
  ['박도윤', '산타조수', '닌텐도 스위치 조이콘', 46000, '회사 점심 마리오카트 대회용'],
  ['최지우', '진저쿠키', '스탠리 퀜처 텀블러', 44900],
  ['정하준', '썰매왕', '로지텍 MX Master 3S', 43500, '손목이 아파요 ㅠㅠ'],
  ['강수아', '호호할매', '르쿠르제 머그 세트', 41800],
  ['조은우', '양말요정', '무선 충전 거치대', 40000],
  ['윤지아', '별사탕', '조말론 바디 크림', 38900, '향기로운 연말 보내고 싶어요'],
  ['장시우', '털장갑', '샤오미 전동 드라이버', 37200],
  ['임하린', '코코아', '보스 미니 블루투스 스피커', 35500],
  ['한예준', '벽난로', '캠핑용 LED 랜턴', 33900, '겨울 캠핑 가야죠'],
  ['오다은', '솜사탕눈', '러쉬 배쓰밤 선물 세트', 32000],
  ['서주원', '종소리', '키크론 키캡 세트', 30500],
  ['신채원', '포근담요', '극세사 전기 담요', 29000, '사무실 발밑이 너무 추워요'],
  ['권지호', '트리꼭대기', '아이폰 맥세이프 지갑', 27500],
  ['황유나', '딸기라떼', '스타벅스 리저브 원두 세트', 26000],
  ['안건우', '군고구마', '휴대용 미니 가습기', 24800],
  ['송서윤', '눈꽃송이', '디퓨저 · 캔들 세트', 23000, '책상에 두고 힐링하려고요'],
  ['류민재', '펭귄발', '스마트 체중계', 21900],
  ['전소율', '리본상자', '마스킹테이프 다이어리 세트', 20500],
  ['홍태윤', '초코칩', '보조배터리 10000mAh', 19000],
  ['고나은', '털모자', '목도리 · 비니 세트', 17800, '출근길이 너무 추워요'],
  ['문현우', '은방울', '고급 볼펜 세트', 16500],
  ['양지민', '꿀호떡', '드립백 커피 30개입', 15000],
  ['손준서', '눈썰매장', '마우스 장패드 XL', 13900],
  ['배하은', '반짝전구', '핸드크림 3종 세트', 12800, '건조한 손 구해 주세요'],
  ['백승현', '크리스피', '데스크 미니 선풍기 겸 히터', 11500],
  ['허수빈', '포인세티아', '귀여운 수면 양말 5켤레', 10200],
  ['남도현', '아기사슴', '무선 마우스 패드 충전기', 9300],
  ['노예린', '눈오리', '눈오리 집게 2개', 8500, '회사 앞 눈 오면 같이 만들어요 ☃️'],
]
const SHAPES = ['ball', 'bell', 'star', 'gift', 'drop']
const COLORS = ['red', 'gold', 'green', 'pink', 'cream', 'blue']
const ANON = new Set([3, 11, 19, 26])

const names = new Set(PEOPLE.map((p) => p[0]))
const nicks = new Set(PEOPLE.map((p) => p[1]))
const items = new Set(PEOPLE.map((p) => p[2]))
const prices = new Set(PEOPLE.map((p) => p[3]))
if (names.size !== 30 || nicks.size !== 30 || items.size !== 30 || prices.size !== 30) throw new Error('겹치는 값이 있어요')

const now = Date.now()
const patch = {}
PEOPLE.forEach(([realName, nickname, giftName, rawPrice, message], i) => {
  const price = cap > 0 ? Math.min(rawPrice, cap) : rawPrice
  const mid = push(child(ref(db), 'members')).key
  const gid = push(child(ref(db), 'gifts')).key
  const ornament = { shape: SHAPES[(i * 3) % SHAPES.length], color: COLORS[(i * 5 + Math.floor(i / 6)) % COLORS.length] }
  // 참여 · 등록 시각을 지난 며칠에 흩어 둔다 (트리 자리 순서가 고정되게 서로 다르게)
  const joinedAt = now - (30 - i) * 3 * 3600_000
  const anonymous = ANON.has(i)
  // 참여자 오너먼트는 아래 backfill 에서 (옛 규칙에서도 나머지는 들어가게)
  patch[`members/${mid}`] = { nickname, joinedAt, createdBy: user.uid, inviteCode: 'seed-demo' }
  patch[`memberPrivate/${mid}`] = { realName, pin: String(1000 + ((i * 7919) % 9000)) }
  patch[`nicknames/${nickname.toLowerCase().replaceAll(' ', '')}`] = mid
  patch[`gifts/${gid}`] = {
    name: giftName,
    price,
    url: `https://www.coupang.com/np/search?q=${encodeURIComponent(giftName)}`,
    hasImage: false,
    anonymous,
    ...(anonymous ? {} : { displayName: nickname }),
    ...(message ? { message } : {}),
    ornament,
    createdAt: joinedAt + 20 * 60_000,
    purchased: false,
  }
  patch[`giftOwners/${gid}`] = { memberId: mid, slot: 's01' }
  patch[`memberGifts/${mid}/s01`] = gid
})
await update(ref(db), patch)
console.log(`참여자 30명 · 소원 30개를 넣었어요 (가격 상한 ${cap || '없음'})`)
await backfill()
await done(0)
