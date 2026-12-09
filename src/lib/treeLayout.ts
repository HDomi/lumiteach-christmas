// 플랫 트리의 좌표계(viewBox 1000 x 1100)와 오너먼트 자리 계산
export const VIEW_W = 1000
export const VIEW_H = 1100
export const CX = VIEW_W / 2

export interface Tier {
  apexY: number
  baseY: number
  halfW: number
}

/** 위에서 아래로 3단 */
export const TIERS: Tier[] = [
  { apexY: 165, baseY: 505, halfW: 285 },
  { apexY: 335, baseY: 790, halfW: 385 },
  { apexY: 555, baseY: 1035, halfW: 470 },
]

export const STAR = { x: CX, y: 150, r: 74 }
export const TRUNK = { x: CX - 48, y: 1020, w: 96, h: 70 }

const halfWidthAt = (t: Tier, y: number) => (t.halfW * (y - t.apexY)) / (t.baseY - t.apexY)

const SLOT_MAX_Y = 930 // 아래쪽 선물상자와 겹치지 않게

/** 점이 트리 안쪽(가장자리에서 margin 이상)에 있는지 */
function insideTree(x: number, y: number, margin: number) {
  if (y > SLOT_MAX_Y) return false
  return TIERS.some((t) => {
    if (y < t.apexY + margin * 2.2 || y > t.baseY - margin * 0.9) return false
    return Math.abs(x - CX) < halfWidthAt(t, y) - margin
  })
}

export interface Slot {
  x: number
  y: number
}

/**
 * 오너먼트 자리. R2 저불일치 수열로 후보를 뽑고 최소 간격을 지켜 채운다.
 * 앞에서부터 몇 개를 써도 트리 전체에 고르게 퍼지고, 항상 같은 순서가 나온다.
 */
export function buildSlots(count = 140, minDist = 62, margin = 34): Slot[] {
  const g = 1.32471795724474602596
  const a1 = 1 / g
  const a2 = 1 / (g * g)
  const top = TIERS[0].apexY
  const bottom = TIERS[TIERS.length - 1].baseY
  const left = CX - TIERS[TIERS.length - 1].halfW
  const width = TIERS[TIERS.length - 1].halfW * 2
  const out: Slot[] = []
  let dist = minDist
  for (let pass = 0; pass < 4 && out.length < count; pass++) {
    for (let i = 1; i < 20000 && out.length < count; i++) {
      const u = (0.5 + a1 * i) % 1
      const v = (0.5 + a2 * i) % 1
      const x = left + u * width
      const y = top + v * (bottom - top)
      if (!insideTree(x, y, margin)) continue
      if (out.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < dist * dist)) continue
      out.push({ x, y })
    }
    dist *= 0.82 // 자리가 모자라면 간격을 줄여 한 번 더
  }
  return out
}

/** 선물 수에 따른 오너먼트 크기 (viewBox 단위) */
export function ornamentSize(n: number) {
  if (n <= 10) return 74
  if (n <= 30) return 62
  if (n <= 60) return 52
  if (n <= 100) return 44
  return 38
}

/* ───────── 가랜드 · 전구 ───────── */

export interface Garland {
  d: string
  bulbs: Slot[]
}

/** 단마다 아래로 처진 곡선 하나 (왼쪽 가장자리 → 오른쪽 가장자리) */
export function buildGarlands(): Garland[] {
  const defs = [
    { tier: 0, y0: 0.72, y1: 0.62, sag: 70 },
    { tier: 1, y0: 0.6, y1: 0.78, sag: 80 },
    { tier: 2, y0: 0.7, y1: 0.62, sag: 95 },
  ]
  return defs.map(({ tier, y0, y1, sag }, gi) => {
    const t = TIERS[tier]
    const ya = t.apexY + (t.baseY - t.apexY) * y0
    const yb = t.apexY + (t.baseY - t.apexY) * y1
    const p0 = { x: CX - halfWidthAt(t, ya) + 6, y: ya }
    const p2 = { x: CX + halfWidthAt(t, yb) - 6, y: yb }
    const p1 = { x: CX, y: (ya + yb) / 2 + sag * 2 }
    const bulbs: Slot[] = []
    const n = 9 + gi * 3
    for (let i = 1; i < n; i++) {
      const s = i / n
      const x = (1 - s) ** 2 * p0.x + 2 * (1 - s) * s * p1.x + s * s * p2.x
      const y = (1 - s) ** 2 * p0.y + 2 * (1 - s) * s * p1.y + s * s * p2.y
      bulbs.push({ x, y })
    }
    return { d: `M ${p0.x} ${p0.y} Q ${p1.x} ${p1.y} ${p2.x} ${p2.y}`, bulbs }
  })
}

/* ───────── 트리 실루엣 (종이 오림 느낌) ───────── */

const f1 = (n: number) => n.toFixed(1)

interface Seg {
  to: Slot
  /** 곡선 조절점 (없으면 직선) */
  c?: Slot
}

const seg = ({ to, c }: Seg) => (c ? ` Q ${f1(c.x)} ${f1(c.y)} ${f1(to.x)} ${f1(to.y)}` : ` L ${f1(to.x)} ${f1(to.y)}`)

/** 가지 끝(아래로 뾰족)을 잇는 물결선. 끝과 끝 사이는 rise 만큼 위로 파인다 */
function scallop(tips: Slot[], rise: number, dy = 0): Seg[] {
  return tips.slice(1).map((b, k) => {
    const a = tips[k]
    return { to: { x: b.x, y: b.y + dy }, c: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - rise + dy } }
  })
}

/** 반폭 w 짜리 가지층의 아래 끝점들. 가운데가 droop 만큼 더 처진다 */
function tipsAcross(y: number, w: number, droop: number, step = 105): Slot[] {
  const n = Math.max(4, Math.round((w * 2) / step))
  return Array.from({ length: n + 1 }, (_, j) => {
    const s = j / n
    return { x: CX - w + s * 2 * w, y: y + droop * Math.sin(Math.PI * s) }
  })
}

/** 두 물결선 사이를 채운 띠 (그림자 · 눈) */
function band(tips: Slot[], rise: number, dyTop: number, dyBottom: number, riseTop = rise) {
  const back = [...tips].reverse()
  const first = { x: tips[0].x, y: tips[0].y + dyBottom }
  const turn = { x: back[0].x, y: back[0].y + dyTop }
  return `M ${f1(first.x)} ${f1(first.y)}${scallop(tips, rise, dyBottom).map(seg).join('')} L ${f1(turn.x)} ${f1(turn.y)}${scallop(back, riseTop, dyTop).map(seg).join('')} Z`
}

/** 옆선에 가지 끝이 툭툭 튀어나오는 높이 (단 높이 비율) */
const NOTCHES = [0.4, 0.7]
const BOTTOM_RISE = 24
const BOTTOM_DROOP = 14

const bottomTips = (t: Tier) => tipsAcross(t.baseY, t.halfW, BOTTOM_DROOP)

/** 꼭대기 → 왼쪽 아래 끝까지의 옆선 (꼭짓점 목록과 각 구간) */
function leftSide(t: Tier): Seg[] {
  const h = t.baseY - t.apexY
  const out: Seg[] = []
  let prev: Slot = { x: CX, y: t.apexY }
  const curveTo = (to: Slot) => {
    // 가지 사이는 살짝 안으로 오목하게
    out.push({ to, c: { x: (prev.x + to.x) / 2 + 7, y: (prev.y + to.y) / 2 } })
    prev = to
  }
  for (const f of NOTCHES) {
    const y = t.apexY + f * h
    const edge = halfWidthAt(t, y)
    curveTo({ x: CX - edge - 18, y: y + 8 })
    prev = { x: CX - halfWidthAt(t, y + 16) + 30, y: y + 16 }
    out.push({ to: prev })
  }
  curveTo(bottomTips(t)[0])
  return out
}

const mirror = (p: Slot): Slot => ({ x: 2 * CX - p.x, y: p.y })

export interface TierArt {
  /** 단 전체 실루엣 */
  outline: string
  /** 안쪽 가지층 아래 그림자 */
  bands: string[]
  /** 단 아래 끝에 쌓인 눈 */
  snow: string
  /** 오른쪽 어두운 면 */
  shade: string
  /** 이 단이 바로 아래 단에 드리우는 그림자 */
  cast: string
}

export function tierArt(t: Tier): TierArt {
  const apex = { x: CX, y: t.apexY }
  const left = leftSide(t)
  const bottom = bottomTips(t)
  // 오른쪽 옆선은 왼쪽을 뒤집어 아래에서 위로 거슬러 올라간다
  const leftPts = [apex, ...left.map((s) => s.to)]
  const right: Seg[] = []
  for (let k = left.length - 1; k >= 0; k--) {
    const c = left[k].c
    right.push({ to: mirror(leftPts[k]), c: c && mirror(c) })
  }
  const outline = `M ${apex.x} ${apex.y}${left.map(seg).join('')}${scallop(bottom, BOTTOM_RISE).map(seg).join('')}${right.map(seg).join('')} Z`

  const h = t.baseY - t.apexY
  const bands = NOTCHES.map((f) => {
    const y = t.apexY + f * h + 6
    return band(tipsAcross(y, halfWidthAt(t, y) + 12, 8, 92), 18, 0, 16)
  })

  return {
    outline,
    bands,
    snow: band(bottom, BOTTOM_RISE, -15, 0, BOTTOM_RISE + 7),
    shade: `M ${CX} ${t.apexY} Q ${CX + t.halfW * 0.03} ${(t.apexY + t.baseY) / 2} ${CX + t.halfW * 0.16} ${t.baseY + 40} L ${CX + t.halfW + 80} ${t.baseY + 40} L ${CX + t.halfW + 80} ${t.apexY - 40} L ${CX} ${t.apexY - 40} Z`,
    cast: band(bottom, BOTTOM_RISE, 0, 26),
  }
}

/** 트리 위에서 반짝이는 작은 별빛 자리 */
export function buildSparkles(count = 18): (Slot & { r: number })[] {
  const out: (Slot & { r: number })[] = []
  for (let i = 1; i < 5000 && out.length < count; i++) {
    const x = CX - 470 + ((0.31 + 0.7548776662 * i) % 1) * 940
    const y = 200 + ((0.17 + 0.5698402910 * i) % 1) * 760
    if (!insideTree(x, y, 22)) continue
    if (out.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 120 * 120)) continue
    out.push({ x, y, r: 7 + (i % 3) * 3 })
  }
  return out
}

export function starPoints(cx: number, cy: number, r: number, inner = 0.45) {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * inner : r
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`)
  }
  return pts.join(' ')
}
