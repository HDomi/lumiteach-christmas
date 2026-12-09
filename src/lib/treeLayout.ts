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

/** 폴리곤 문자열 */
export const tierHalves = (t: Tier) => ({
  left: `${CX},${t.apexY} ${CX - t.halfW},${t.baseY} ${CX},${t.baseY}`,
  right: `${CX},${t.apexY} ${CX + t.halfW},${t.baseY} ${CX},${t.baseY}`,
})

export function starPoints(cx: number, cy: number, r: number, inner = 0.45) {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * inner : r
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`)
  }
  return pts.join(' ')
}
