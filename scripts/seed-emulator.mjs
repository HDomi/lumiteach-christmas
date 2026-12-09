// 로컬 에뮬레이터에 어드민 비밀번호 · 기본 설정 · 데모 초대/TV 링크 · 샘플 선물을 넣는다.
// 사용: npm run dev:emu (다른 터미널) → npm run seed  [--gifts=12]
const PROJECT = 'demo-lumi-wish'
const NS = `${PROJECT}-default-rtdb`
const DB = `http://127.0.0.1:9000`
const ADMIN_PASSWORD = 'lumi-admin-1225'

const arg = (k, d) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`))
  return a ? a.split('=')[1] : d
}
const giftCount = Number(arg('gifts', '10'))

async function http(method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const dbPut = (path, value) => http('PUT', `${DB}/${path}.json?ns=${NS}`, value, { Authorization: 'Bearer owner' })

const SAMPLES = [
  ['무선 충전기', 29900, 'ball', 'red', '책상 위 케이블 지옥 탈출하고 싶어요'],
  ['핸드크림 세트', 19900, 'bell', 'gold', ''],
  ['보드게임 할리갈리', 25000, 'gift', 'pink', '점심시간에 같이 해요!'],
  ['스탠리 텀블러', 32000, 'drop', 'cream', '물 많이 마시기 프로젝트'],
  ['블루투스 키보드', 45000, 'star', 'green', ''],
  ['향초 디퓨저', 22000, 'ball', 'blue', '야근할 때 마음의 평화'],
  ['넥 마사지기', 39000, 'bell', 'red', '거북목 구조 요청'],
  ['커피 원두 1kg', 28000, 'ball', 'gold', '탕비실 원두 업그레이드'],
  ['미니 가습기', 18000, 'drop', 'pink', ''],
  ['게이밍 마우스', 49000, 'gift', 'blue', '클릭 한 번에 코드 리뷰 끝'],
  ['귀여운 슬리퍼', 15000, 'star', 'cream', ''],
  ['초코 선물세트', 21000, 'ball', 'green', '당 충전'],
]

const slots = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`s${String(i + 1).padStart(2, '0')}`, true]))

async function main() {
  const now = Date.now()
  const root = {
    config: { adminPassword: ADMIN_PASSWORD },
    settings: {
      eventTag: '2026 CHRISTMAS & YEAR-END PARTY',
      eventTitle: '루미친 크리스마스',
      eventSubtitle: '루미티치 개발하랬더니 미친놈들이 축제를 열었다.',
      eventDate: now + 9 * 86400000,
      deadline: now + 7 * 86400000,
      registrationOpen: true,
      priceCap: 50000,
      maxPerMember: 3,
      qrInviteCode: 'DEMO2026',
      showInviteQr: true,
      allowedSlots: slots(3),
    },
    invites: { DEMO2026: { active: true, createdAt: now, expiresAt: 0, label: '데모 초대 링크' } },
    displays: { TVDEMO2026: { active: true, createdAt: now, label: '회의실 TV' } },
    members: {},
    memberPrivate: {},
    nicknames: {},
    gifts: {},
    giftOwners: {},
    memberGifts: {},
  }
  const names = ['루미', '산타개발자', '눈사람', '루돌프', '크리스']
  names.forEach((n, i) => {
    const mid = `demo-m${i + 1}`
    root.members[mid] = { nickname: n, joinedAt: now - (10 - i) * 3600000, createdBy: `demo-uid-${i + 1}`, inviteCode: 'DEMO2026' }
    root.memberPrivate[mid] = { realName: `구성원${i + 1}`, pin: '1225' }
    root.nicknames[n.toLowerCase().replaceAll(' ', '')] = mid
  })
  for (let i = 0; i < Math.min(giftCount, SAMPLES.length * 4); i++) {
    const [name, price, shape, color, message] = SAMPLES[i % SAMPLES.length]
    const mi = i % names.length
    const mid = `demo-m${mi + 1}`
    const gid = `demo-g${String(i + 1).padStart(3, '0')}`
    const slot = `s${String(Math.floor(i / names.length) + 1).padStart(2, '0')}`
    const anonymous = i % 4 === 3
    root.gifts[gid] = {
      name: i >= SAMPLES.length ? `${name} ${Math.floor(i / SAMPLES.length) + 1}` : name,
      price,
      url: `https://www.coupang.com/np/search?q=${encodeURIComponent(name)}`,
      hasImage: false,
      anonymous,
      ...(anonymous ? {} : { displayName: names[mi] }),
      ornament: { shape, color },
      createdAt: now - (giftCount - i) * 600000,
      purchased: i % 3 === 0,
      ...(message ? { message } : {}),
    }
    root.giftOwners[gid] = { memberId: mid, slot }
    root.memberGifts[mid] ??= {}
    root.memberGifts[mid][slot] = gid
  }
  await dbPut('', root)
  console.log(`seeded: admin password ${ADMIN_PASSWORD} (로고 5번), invite #/join/DEMO2026, tv #/tv/TVDEMO2026, gifts ${Object.keys(root.gifts).length}`)
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
