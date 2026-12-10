// 오너먼트 레이스: 오너먼트(참여자)가 크리스마스 장애물 코스를 굴러 내려가는 물리 시뮬레이션.
// planck.js(Box2D). 좌표는 미터 단위, y 는 아래로 갈수록 커진다 (중력 +y).
import { Box, Chain, Circle, World, type Body } from 'planck'

export const COURSE_W = 24
export const GOAL_Y = 112
export const MARBLE_R = 0.32

export type Vec = [number, number]

/** 그리기용 장애물 정보 (물리 몸체와 짝) */
export type Obstacle =
  | { k: 'wall'; pts: Vec[] }
  | { k: 'peg'; x: number; y: number; r: number; style: 'cane' | 'light' }
  | { k: 'bumper'; x: number; y: number; r: number; hitAt: number; tone: number }
  | { k: 'gift'; x: number; y: number; hw: number; hh: number; a: number; tone: number }
  | { k: 'spinner'; x: number; y: number; len: number; bars: number; style: 'cane' | 'flake'; body: Body }

export interface RaceEntry {
  id: string
  name: string
  shape: string
  color: string
}

export interface Marble {
  entry: RaceEntry
  body: Body | null
  x: number
  y: number
  angle: number
  /** 도착 순서 (1부터), 아직이면 0 */
  rank: number
  finishedAt: number
  /** 끼임 감지 */
  stuckX: number
  stuckY: number
  stuckT: number
}

const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
const shuffle = <T>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const mirror = (pts: Vec[]): Vec[] => pts.map(([x, y]) => [COURSE_W - x, y])

/** 바깥 벽 (왼쪽). 오른쪽은 좌우 대칭. 위는 TOP_CAP 에서 막힌다 */
export const TOP_CAP = -14
export const LEFT_WALL: Vec[] = [
  [1, TOP_CAP], [1, 4], [7.2, 14.5], [7.2, 16], [3, 24], [3, 86], [9.4, 97], [9.4, 101.5], [10.2, 103], [10.2, GOAL_Y + 6],
]
const RIGHT_WALL = mirror(LEFT_WALL)

/** 바깥 벽이 높이 y 에서 지나는 x */
function wallX(pts: Vec[], y: number) {
  if (y <= pts[0][1]) return pts[0][0]
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    if (y <= y1) return y1 === y0 ? Math.max(x0, x1) : x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
  }
  return pts[pts.length - 1][0]
}
/** 높이 y 에서 코스 안쪽 범위 [왼쪽 벽, 오른쪽 벽] */
export const corridor = (y: number): [number, number] => [wallX(LEFT_WALL, y), wallX(RIGHT_WALL, y)]

/**
 * 코스 (위 → 아래)
 *  0. 출발 상자 (모두 한꺼번에 떨어진다)
 *  1. 깔때기 + 지팡이 사탕 핀
 *  2. 눈송이 회전판 + 양옆 선물상자 쐐기
 *  3. 썰매 비탈 지그재그
 *  4. 트리 모양 방울 범퍼 (통통 튀김)
 *  5. 지팡이 사탕 회전 막대 다섯 개 (방향 번갈아)
 *  6. 선물상자 다이아몬드 격자
 *  7. 굴뚝 깔때기 + 느린 회전 막대 → 도착
 */
function buildCourse() {
  const obs: Obstacle[] = []
  // 바깥 벽 + 위 뚜껑을 한 줄로 이어 빈틈이 없게 (아래 도착선 밑만 열려 있다)
  obs.push({ k: 'wall', pts: [...[...LEFT_WALL].reverse(), ...RIGHT_WALL] })

  // 1. 깔때기 안 핀 (엇갈린 줄)
  for (let row = 0; row < 5; row++) {
    const y = 5.6 + row * 1.7
    const half = 9.6 - row * 1.15
    const n = Math.round(half / 1.6)
    for (let i = -n; i <= n; i++) {
      const x = 12 + i * 1.6 + (row % 2 ? 0.8 : 0)
      if (Math.abs(x - 12) < half - 0.6) obs.push({ k: 'peg', x, y, r: 0.22, style: 'cane' })
    }
  }

  // 2. 눈송이 회전판 + 쐐기
  obs.push({ k: 'gift', x: 7, y: 21.5, hw: 0.9, hh: 0.9, a: Math.PI / 4, tone: 0 })
  obs.push({ k: 'gift', x: 17, y: 21.5, hw: 0.9, hh: 0.9, a: Math.PI / 4, tone: 1 })

  // 3. 썰매 비탈 지그재그 (벽에 붙은 기울어진 판)
  obs.push({ k: 'wall', pts: [[3, 27], [14.5, 29.6]] })
  obs.push({ k: 'wall', pts: [[21, 32.6], [9.5, 35.2]] })
  obs.push({ k: 'wall', pts: [[3, 38.2], [14.5, 40.8]] })
  obs.push({ k: 'wall', pts: [[21, 43.8], [9.5, 46.4]] })

  // 4. 트리 모양 범퍼 (꼭대기 하나 → 아래로 넓어짐)
  let tone = 0
  for (let row = 0; row < 5; row++) {
    const y = 50 + row * 2.3
    for (let i = 0; i <= row; i++) {
      const x = 12 + (i - row / 2) * 3.1
      obs.push({ k: 'bumper', x, y, r: 0.55, hitAt: -1, tone: tone++ % 3 })
    }
  }
  // 트리 양옆 작은 전구 핀
  for (let i = 0; i < 5; i++) {
    obs.push({ k: 'peg', x: 4.4 + (i % 2) * 0.9, y: 50 + i * 1.8, r: 0.2, style: 'light' })
    obs.push({ k: 'peg', x: 19.6 - (i % 2) * 0.9, y: 50 + i * 1.8, r: 0.2, style: 'light' })
  }

  // 6. 선물상자 다이아몬드 격자
  for (let row = 0; row < 6; row++) {
    const y = 73 + row * 2.2
    for (let i = 0; i < 7; i++) {
      const x = 4.6 + i * 2.5 + (row % 2 ? 1.25 : 0)
      if (x > 20.4) continue
      obs.push({ k: 'gift', x, y, hw: 0.36, hh: 0.36, a: Math.PI / 4, tone: (row + i) % 3 })
    }
  }

  return obs
}

/**
 * 코스 점검: 모든 구조물이 바깥 벽 안에 있고, 벽과 사이에 오너먼트가 지나갈 틈이 있는지.
 * 벽에 붙은 비탈(wall)과 일부러 벽에 걸친 출구 막대는 제외. 문제 목록을 돌려준다.
 */
export function validateCourse(obstacles: Obstacle[]): string[] {
  const gap = MARBLE_R * 2 + 0.1
  const out: string[] = []
  for (const o of obstacles) {
    if (o.k === 'wall') continue
    const e = o.k === 'peg' || o.k === 'bumper' ? o.r : o.k === 'gift' ? Math.hypot(o.hw, o.hh) : o.len + 0.13
    if (o.k === 'spinner' && o.y > 95) continue
    for (const y of [o.y - e, o.y, o.y + e]) {
      const [L, R] = corridor(y)
      if (o.x - e < L + gap || o.x + e > R - gap) {
        out.push(`${o.k} (${o.x.toFixed(1)}, ${o.y.toFixed(1)}) 벽까지 틈 부족: L=${L.toFixed(2)} R=${R.toFixed(2)} 범위=${(o.x - e).toFixed(2)}~${(o.x + e).toFixed(2)}`)
        break
      }
    }
  }
  return out
}

export class RaceEngine {
  world = new World({ gravity: { x: 0, y: 16 } })
  obstacles: Obstacle[] = []
  marbles: Marble[] = []
  finished: Marble[] = []
  time = 0
  /** 1 = 실시간, 첫 도착 직전에 잠깐 느리게 */
  timeScale = 1
  /** 벽을 뚫고 나가 되돌린 횟수 (점검용) */
  rescued = 0
  started = false
  private acc = 0
  private bumperOf = new Map<unknown, Extract<Obstacle, { k: 'bumper' }>>()
  onFinish?: (m: Marble) => void

  constructor(entries: RaceEntry[]) {
    this.obstacles = buildCourse()
    for (const o of this.obstacles) this.addBody(o)
    // 회전판들 (몸체가 필요해 따로)
    this.addSpinner(12, 19.2, 3.4, 3, 'flake', 1.6)
    ;[5.3, 8.65, 12, 15.35, 18.7].forEach((x, i) => this.addSpinner(x, 64.5, 1.3, 1, 'cane', i % 2 ? -2.4 : 2.4))
    // 출구 바로 앞 큰 십자 막대: 축은 가운데 그대로, 끝이 양쪽 벽에 살짝 걸친다 (빠져나갈 틈 없이 막았다 열었다)
    this.addSpinner(12, 99.2, 2.85, 2, 'cane', 1.15)

    this.world.on('begin-contact', (c) => {
      const a = c.getFixtureA().getUserData()
      const b = c.getFixtureB().getUserData()
      const bump = this.bumperOf.get(a) ?? this.bumperOf.get(b)
      if (bump) bump.hitAt = this.time
    })

    // 출발 상자: 무작위 순서로 촘촘히 쌓는다
    const order = shuffle([...entries])
    const cols = Math.max(4, Math.min(14, Math.ceil(Math.sqrt(order.length * 3))))
    order.forEach((entry, i) => {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = 12 + (col - (cols - 1) / 2) * (MARBLE_R * 2.6) + (rand() - 0.5) * 0.2
      const y = 2.6 - row * (MARBLE_R * 2.6)
      const body = this.world.createDynamicBody({ position: { x, y }, bullet: true, angularDamping: 0.05 })
      body.createFixture({
        shape: new Circle({ x: 0, y: 0 }, MARBLE_R),
        density: 0.8 + rand() * 0.4,
        friction: 0.08,
        restitution: 0.35,
      })
      this.marbles.push({ entry, body, x, y, angle: 0, rank: 0, finishedAt: 0, stuckX: x, stuckY: y, stuckT: 0 })
    })
  }

  private addBody(o: Obstacle) {
    if (o.k === 'wall') {
      const b = this.world.createBody()
      b.createFixture({ shape: new Chain(o.pts.map(([x, y]) => ({ x, y })), false), friction: 0.1, restitution: 0.2 })
    } else if (o.k === 'peg') {
      const b = this.world.createBody({ position: { x: o.x, y: o.y } })
      b.createFixture({ shape: new Circle({ x: 0, y: 0 }, o.r), friction: 0.05, restitution: 0.45 })
    } else if (o.k === 'bumper') {
      const b = this.world.createBody({ position: { x: o.x, y: o.y } })
      const key = {}
      b.createFixture({ shape: new Circle({ x: 0, y: 0 }, o.r), restitution: 1.15, friction: 0, userData: key })
      this.bumperOf.set(key, o)
    } else if (o.k === 'gift') {
      const b = this.world.createBody({ position: { x: o.x, y: o.y }, angle: o.a })
      b.createFixture({ shape: new Box(o.hw, o.hh), friction: 0.1, restitution: 0.3 })
    }
  }

  private addSpinner(x: number, y: number, len: number, bars: number, style: 'cane' | 'flake', speed: number) {
    const body = this.world.createKinematicBody({ position: { x, y } })
    for (let i = 0; i < bars; i++) {
      body.createFixture({ shape: new Box(len, 0.13, { x: 0, y: 0 }, (i * Math.PI) / bars), friction: 0.2, restitution: 0.3 })
    }
    body.setAngularVelocity(speed)
    this.obstacles.push({ k: 'spinner', x, y, len, bars, style, body })
  }

  get remaining() {
    return this.marbles.length - this.finished.length
  }

  /** 선두(가장 아래에 있는 아직 도착 안 한 오너먼트)의 y */
  leaderY() {
    let y = -Infinity
    for (const m of this.marbles) if (!m.rank && m.y > y) y = m.y
    return y === -Infinity ? GOAL_Y : y
  }

  /** 실시간 순위: 도착한 순서, 그다음 아래에 있는 순 */
  standings() {
    const running = this.marbles.filter((m) => !m.rank).sort((a, b) => b.y - a.y)
    return [...this.finished, ...running]
  }

  /** 고정 간격(1/120초)으로 물리를 진행한다. 프레임이 밀려도 한 번에 최대 0.1초까지만 */
  update(dt: number) {
    if (!this.started) return
    this.acc += Math.min(dt, 0.1) * this.timeScale
    const STEP = 1 / 120
    while (this.acc >= STEP) {
      this.acc -= STEP
      this.time += STEP
      this.world.step(STEP, 6, 2)
    }
    for (const m of this.marbles) {
      if (!m.body) continue
      const p = m.body.getPosition()
      m.x = p.x
      m.y = p.y
      m.angle = m.body.getAngle()
      if (m.y > GOAL_Y) {
        m.rank = this.finished.length + 1
        m.finishedAt = this.time
        this.finished.push(m)
        this.world.destroyBody(m.body)
        m.body = null
        this.onFinish?.(m)
        continue
      }
      // 벽 밖으로 나갔으면(회전 막대에 밀려 뚫리는 등) 바로 코스 안으로 되돌린다
      const [L, R] = corridor(m.y)
      if (m.x < L || m.x > R || m.y < TOP_CAP) {
        const y = Math.max(m.y, TOP_CAP + 1)
        const [l, r] = corridor(y)
        const x = Math.min(r - MARBLE_R * 1.6, Math.max(l + MARBLE_R * 1.6, m.x))
        m.body.setPosition({ x, y })
        m.body.setLinearVelocity({ x: 0, y: 0 })
        m.x = x
        m.y = y
        this.rescued++
        continue
      }
      // 2.5초 동안 거의 안 움직였으면 살짝 튕겨 준다 (어딘가 끼었을 때)
      if (Math.hypot(m.x - m.stuckX, m.y - m.stuckY) > 0.25) {
        m.stuckX = m.x
        m.stuckY = m.y
        m.stuckT = this.time
      } else if (this.time - m.stuckT > 2.5) {
        m.body.applyLinearImpulse({ x: (rand() - 0.5) * 0.9, y: -0.6 }, m.body.getWorldCenter(), true)
        m.stuckT = this.time
      }
    }
  }

  start() {
    this.started = true
  }
}
