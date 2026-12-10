// 오너먼트 레이스 그리기 (Canvas 2D).
// 최적화: 움직이지 않는 코스는 세로 타일(캔버스)로 한 번만 그려 두고, 매 프레임에는
// 보이는 타일 1~2장 + 회전판 · 범퍼 반짝임 · 오너먼트 · 이름만 그린다.
import { COURSE_W, GOAL_Y, MARBLE_R, corridor, type Marble, type Obstacle, type RaceEngine, type RaceEvent } from './raceEngine'

const TILE_H = 16 // 타일 하나의 높이 (미터)
const TOP_Y = -8 // 그리기 시작하는 높이
const VIEW_H = 24 // 화면에 보이는 높이 (미터)
const TONES = [
  ['#c4434c', '#e9cf86'],
  ['#3f8a5a', '#f4e7c5'],
  ['#d9b45a', '#a63a43'],
]
const BUMPER = [
  ['#f2d27a', '#a37a2c'],
  ['#e0606a', '#8e2932'],
  ['#6fbf8a', '#2b6143'],
]

interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Flake { x: number; y: number; r: number; v: number }

export class RaceRenderer {
  private ctx: CanvasRenderingContext2D
  private dpr = 1
  private w = 1
  private h = 1
  /** 기본 배율 (px/m, CSS 픽셀). 실제 배율 = scale * zoom */
  private scale = 30
  /** 코스 가운데 x (CSS px): 왼쪽 미니맵 · 오른쪽 도착 순서판을 피해서 */
  private centerX = 0
  /* 카메라 (미터) */
  private camX = COURSE_W / 2
  private camY = 3
  private zoom = 1
  /** 사용자가 드래그 · 휠로 시점을 잡은 동안 (마지막 조작 후 6초 지나면 자동 시점으로) */
  private manualUntil = 0
  /** 출구 확대 중인지 (화면 표시용) */
  exitFocus = false
  private tiles = new Map<number, HTMLCanvasElement>()
  private mini: HTMLCanvasElement | null = null
  private miniRect = { x: 0, y: 0, w: 0, h: 0, s: 1 }
  private particles: Particle[] = []
  private flakes: Flake[] = []
  private lastFinished = 0
  /** 불꽃을 터뜨린 마지막 사건 시각 */
  private lastEventT = -1

  constructor(
    private canvas: HTMLCanvasElement,
    private engine: RaceEngine,
    private sprites: Map<string, HTMLCanvasElement>,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: true })!
    for (let i = 0; i < 46; i++) this.flakes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.02 + Math.random() * 0.05 })
    this.resize()
  }

  resize() {
    const r = this.canvas.getBoundingClientRect()
    this.w = Math.max(1, r.width)
    this.h = Math.max(1, r.height)
    // 픽셀 수 상한 (약 220만): 큰 화면에서도 그리는 양이 일정하게
    this.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2_200_000 / (this.w * this.h)))
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
    // 왼쪽 미니맵 폭, 오른쪽 도착 순서판 폭을 빼고 남는 가운데에 코스를 맞춘다
    const miniW = COURSE_W * ((this.h * 0.82) / (GOAL_Y + 6 - TOP_Y))
    const left = 24 + miniW + 24
    const right = Math.min(this.h * 0.3, this.w * 0.22) + 24
    this.scale = Math.min(this.h / VIEW_H, (this.w - left - right) / (COURSE_W + 1))
    this.centerX = left + (this.w - left - right) / 2
    this.tiles.clear()
    this.mini = null
  }

  /* ───────── 시점 조작 (드래그 · 휠 · 미니맵) ───────── */

  get manual() {
    return performance.now() < this.manualUntil
  }
  private touch() {
    this.manualUntil = performance.now() + 6000
  }
  /** 화면을 끌어 시점 이동 (CSS px) */
  panBy(dx: number, dy: number) {
    const S = this.scale * this.zoom
    this.camX -= dx / S
    this.camY -= dy / S
    this.touch()
    this.clampCam()
  }
  /** 커서 위치를 기준으로 확대 · 축소 */
  zoomAt(factor: number, px: number, py: number) {
    const S0 = this.scale * this.zoom
    const wx = this.camX + (px - this.centerX) / S0
    const wy = this.camY + (py - this.h / 2) / S0
    this.zoom = Math.max(0.6, Math.min(3, this.zoom * factor))
    const S1 = this.scale * this.zoom
    this.camX = wx - (px - this.centerX) / S1
    this.camY = wy - (py - this.h / 2) / S1
    this.touch()
    this.clampCam()
  }
  /** 미니맵을 눌렀으면 그 높이로 이동하고 true */
  jumpFromMinimap(px: number, py: number) {
    const m = this.miniRect
    if (px < m.x - 8 || px > m.x + m.w + 8 || py < m.y || py > m.y + m.h) return false
    this.camY = TOP_Y + (py - m.y) / m.s
    this.camX = COURSE_W / 2
    this.touch()
    this.clampCam()
    return true
  }
  resumeAuto() {
    this.manualUntil = 0
  }

  private clampCam() {
    const S = this.scale * this.zoom
    const half = this.h / S / 2
    const lo = TOP_Y + half - 4
    const hi = GOAL_Y + 5 - half
    this.camY = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, this.camY))
    this.camX = Math.max(0, Math.min(COURSE_W, this.camX))
  }

  /**
   * 자동 시점: 출발 전엔 출발 상자, 달리는 중엔 선두를 조금 앞서 따라가고,
   * 누구든 출구 가까이(마지막 깔때기) 오면 출구를 확대해 보여 준다.
   */
  private updateCamera(dt: number) {
    const e = this.engine
    let ty = 3
    let tz = 1
    const near = e.marbles.some((m) => !m.rank && m.y > GOAL_Y - 17)
    this.exitFocus = e.started && (near || !e.remaining)
    if (this.exitFocus) {
      ty = GOAL_Y - 6
      tz = 1.85
    } else if (e.started) ty = e.leaderY() + 3.5
    if (this.manual) return this.clampCam()
    const k = 1 - Math.exp(-dt * 3)
    this.zoom += (tz - this.zoom) * k
    this.camX += (COURSE_W / 2 - this.camX) * k
    this.camY += (ty - this.camY) * k
    this.clampCam()
  }

  render(dt: number) {
    const { ctx, engine: e } = this
    this.updateCamera(dt)
    const S = this.scale * this.zoom
    const px = this.dpr * S
    const ox = this.centerX - this.camX * S
    const oy = this.h / 2 - this.camY * S
    const top = this.camY - this.h / S / 2
    const bottom = this.camY + this.h / S / 2
    const visible = (y: number, m = 3) => y > top - m && y < bottom + m
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)

    this.drawFlakes(dt)

    if (Math.abs(this.zoom - 1) < 0.03) {
      // 정적인 코스: 보이는 타일만 (기본 배율로 미리 그려 둔 그림을 그대로)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      const first = Math.floor((top - TOP_Y) / TILE_H)
      const last = Math.floor((bottom - TOP_Y) / TILE_H)
      const pad = 2
      for (let t = Math.max(0, first); t <= last; t++) {
        const ty = TOP_Y + t * TILE_H
        ctx.drawImage(this.tile(t), Math.round((ox - pad * S) * this.dpr), Math.round((oy + ty * S) * this.dpr))
      }
      ctx.setTransform(px, 0, 0, px, ox * this.dpr, oy * this.dpr)
    } else {
      // 확대 · 축소 중: 보이는 구조물만 직접 그린다 (확대하면 보이는 개수가 적어 가볍다)
      ctx.setTransform(px, 0, 0, px, ox * this.dpr, oy * this.dpr)
      this.drawStatic(ctx, (y, m) => visible(y, m))
    }

    // 범퍼 · 슬링샷 반짝임 (맞은 직후 0.35초): 범퍼는 부풀었다 꺼지고 충격파 고리가 퍼진다
    for (const o of e.obstacles) {
      if ((o.k !== 'bumper' && o.k !== 'kicker') || o.hitAt < 0) continue
      const k = 1 - (e.time - o.hitAt) / 0.35
      if (k <= 0) continue
      if (o.k === 'kicker') {
        if (!visible(o.a[1])) continue
        ctx.globalAlpha = k
        ctx.lineCap = 'round'
        ctx.strokeStyle = '#ffe39a'
        ctx.lineWidth = 0.5
        ctx.beginPath()
        ctx.moveTo(o.a[0], o.a[1])
        ctx.lineTo(o.b[0], o.b[1])
        ctx.stroke()
        ctx.globalAlpha = 1
        continue
      }
      if (!visible(o.y)) continue
      ctx.globalAlpha = k * 0.85
      ctx.fillStyle = '#fff6dc'
      ctx.beginPath()
      ctx.arc(o.x, o.y, o.r * (1.05 + (1 - k) * 0.25), 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = k
      ctx.strokeStyle = '#ffe39a'
      ctx.lineWidth = 0.12
      ctx.beginPath()
      ctx.arc(o.x, o.y, o.r * (1.2 + (1 - k) * 1.6), 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }

    for (const o of e.obstacles) if (o.k === 'spinner' && visible(o.y, o.len)) this.drawSpinner(o)

    // 워프 · 재출발 불꽃
    for (const ev of e.events) {
      if (ev.t <= this.lastEventT) continue
      this.burst(ev.x, ev.y + 0.9, ev.tone)
      this.lastEventT = ev.t
    }

    // 도착 불꽃
    if (e.finished.length > this.lastFinished) {
      for (const m of e.finished.slice(this.lastFinished)) this.burst(m.x, GOAL_Y)
      this.lastFinished = e.finished.length
    }
    this.drawParticles(dt)

    // 오너먼트 (굴러가는 대로 회전)
    const leader = e.started && e.remaining ? e.standings()[e.finished.length] : null
    for (const m of e.marbles) {
      if (m.rank || m.warp || !visible(m.y)) continue
      if (m === leader) {
        ctx.fillStyle = 'rgba(255, 220, 140, 0.28)'
        ctx.beginPath()
        ctx.arc(m.x, m.y, MARBLE_R * 2, 0, Math.PI * 2)
        ctx.fill()
      }
      this.drawMarble(m)
    }

    // 이름표 (회전 없이, 화면 픽셀 크기로)
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const fs = Math.max(11, Math.min(24, S * 0.42))
    ctx.font = `700 ${fs}px Pretendard, 'Apple SD Gothic Neo', sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(6, 10, 24, 0.85)'
    for (const m of e.marbles) {
      if (m.rank || m.warp || !visible(m.y)) continue
      const sx = ox + m.x * S
      const sy = oy + (m.y + MARBLE_R * 1.4) * S
      ctx.strokeText(m.entry.name, sx, sy)
      ctx.fillStyle = m === leader ? '#ffe39a' : '#ffffff'
      ctx.fillText(m.entry.name, sx, sy)
    }

    this.drawEvents(e.events, e.time, ox, oy, S, visible)

    this.drawMinimap(top, bottom, this.camX - this.w / S / 2, this.camX + this.w / S / 2)
  }

  /** 정적인 구조물을 그린다 (타일 굽기 · 확대 중 직접 그리기 공용). ctx 는 월드 좌표 */
  private drawStatic(g: CanvasRenderingContext2D, inRange: (y: number, m: number) => boolean) {
    for (const o of this.engine.obstacles) {
      if (o.k === 'wall') this.drawWall(g, o.pts)
      else if (o.k === 'peg' && inRange(o.y, 2)) this.drawPeg(g, o)
      else if (o.k === 'bumper' && inRange(o.y, 2)) this.drawBumper(g, o)
      else if (o.k === 'gift' && inRange(o.y, 2)) this.drawGift(g, o)
      else if (o.k === 'chimney' && inRange(o.y, 2)) this.drawChimney(g, o)
      else if (o.k === 'kicker' && inRange(o.a[1], 4)) this.drawKicker(g, o)
    }

    if (inRange(GOAL_Y, 4)) this.drawGoal(g)
  }

  private drawMarble(m: Marble) {
    const img = this.sprites.get(`${m.entry.shape}-${m.entry.color}`)
    const { ctx } = this
    ctx.save()
    ctx.translate(m.x, m.y)
    ctx.rotate(m.angle)
    if (img) {
      // 오너먼트 그림(100x120)의 몸통 중심(50, 64), 반지름 42 를 공에 맞춘다
      // TV 에서 잘 보이게 물리 크기보다 25% 크게 그린다
      const s = (MARBLE_R * 1.25) / 42
      ctx.drawImage(img, -50 * s, -64 * s, 100 * s, 120 * s)
    } else {
      ctx.fillStyle = '#e0606a'
      ctx.beginPath()
      ctx.arc(0, 0, MARBLE_R, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  private drawSpinner(o: Extract<Obstacle, { k: 'spinner' }>) {
    const { ctx } = this
    const a0 = o.body.getAngle()
    ctx.save()
    ctx.translate(o.x, o.y)
    ctx.lineCap = 'round'
    for (let i = 0; i < o.bars; i++) {
      const a = a0 + (i * Math.PI) / o.bars
      const dx = Math.cos(a) * o.len
      const dy = Math.sin(a) * o.len
      if (o.style === 'cane') {
        ctx.lineWidth = 0.3
        ctx.strokeStyle = '#fbf3e4'
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(-dx, -dy)
        ctx.lineTo(dx, dy)
        ctx.stroke()
        ctx.strokeStyle = '#c4343f'
        ctx.setLineDash([0.22, 0.26])
        ctx.stroke()
      } else {
        ctx.setLineDash([])
        ctx.lineWidth = 0.28
        ctx.strokeStyle = '#d8ecff'
        ctx.beginPath()
        ctx.moveTo(-dx, -dy)
        ctx.lineTo(dx, dy)
        // 눈송이 가지
        for (const sgn of [-1, 1]) {
          for (const f of [0.5, 0.78]) {
            const bx = dx * f * sgn
            const by = dy * f * sgn
            const bl = o.len * 0.22
            for (const t of [-0.6, 0.6]) {
              const ba = a + (sgn > 0 ? 0 : Math.PI) + Math.PI + t
              ctx.moveTo(bx, by)
              ctx.lineTo(bx + Math.cos(ba) * -bl, by + Math.sin(ba) * -bl)
            }
          }
        }
        ctx.stroke()
      }
    }
    ctx.setLineDash([])
    ctx.fillStyle = o.style === 'cane' ? '#e9cf86' : '#ffffff'
    ctx.beginPath()
    ctx.arc(0, 0, 0.28, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private burst(x: number, y: number, tone: RaceEvent['tone'] | 'finish' = 'finish') {
    const colors =
      tone === 'gold' ? ['#ffe39a', '#fff6dc', '#f2b84b'] : tone === 'blue' ? ['#a0d2ff', '#d8ecff', '#6f9fe0'] : tone === 'white' ? ['#ffffff', '#d8ecff', '#ffe39a'] : ['#ffe39a', '#fff6dc', '#ff9f8a', '#9fe0b4', '#86b3e6']
    for (let i = 0; i < 18; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const v = 4 + Math.random() * 7
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: colors[i % colors.length] })
    }
  }

  private drawParticles(dt: number) {
    const { ctx } = this
    this.particles = this.particles.filter((p) => (p.life -= dt * 1.1) > 0)
    for (const p of this.particles) {
      p.vy += 14 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      ctx.globalAlpha = p.life
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - 0.09, p.y - 0.09, 0.18, 0.18)
    }
    ctx.globalAlpha = 1
  }

  private drawFlakes(dt: number) {
    const { ctx } = this
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    for (const f of this.flakes) {
      f.y += f.v * dt
      if (f.y > 1.02) f.y = -0.02
      ctx.fillRect(f.x * this.w, f.y * this.h, f.r, f.r)
    }
  }

  /** 떠오르는 글씨 (워프 · 재출발). 화면 픽셀 크기로 */
  private drawEvents(events: RaceEvent[], now: number, ox: number, oy: number, S: number, visible: (y: number) => boolean) {
    const { ctx } = this
    const LIFE = 1.8
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const fs = Math.max(14, Math.min(34, S * 0.6))
    ctx.font = `900 ${fs}px Pretendard, 'Apple SD Gothic Neo', sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = 'rgba(6, 10, 24, 0.9)'
    for (const ev of events) {
      const age = now - ev.t
      if (age < 0 || age > LIFE || !visible(ev.y)) continue
      const pop = Math.min(1, age / 0.15)
      ctx.globalAlpha = Math.min(1, (LIFE - age) / 0.4)
      const sx = ox + ev.x * S
      const sy = oy + (ev.y - age * 0.9) * S
      ctx.save()
      ctx.translate(sx, sy)
      ctx.scale(0.6 + pop * 0.4, 0.6 + pop * 0.4)
      ctx.strokeText(ev.text, 0, 0)
      ctx.fillStyle = ev.tone === 'gold' ? '#ffe39a' : ev.tone === 'blue' ? '#a0d2ff' : '#ffffff'
      ctx.fillText(ev.text, 0, 0)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }

  /* ───────── 정적 코스 타일 ───────── */

  private tile(t: number) {
    let c = this.tiles.get(t)
    if (c) return c
    const pad = 2
    const px = this.dpr * this.scale
    c = document.createElement('canvas')
    c.width = Math.ceil((COURSE_W + pad * 2) * px)
    c.height = Math.ceil(TILE_H * px) + 1
    const g = c.getContext('2d')!
    const y0 = TOP_Y + t * TILE_H
    g.setTransform(px, 0, 0, px, pad * px, -y0 * px)
    this.drawStatic(g, (y, m) => y > y0 - m && y < y0 + TILE_H + m)
    this.tiles.set(t, c)
    return c
  }

  private drawWall(g: CanvasRenderingContext2D, pts: [number, number][]) {
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.strokeStyle = 'rgba(120, 160, 230, 0.35)'
    g.lineWidth = 0.75
    g.stroke()
    g.strokeStyle = '#eef4fb'
    g.lineWidth = 0.38
    g.stroke()
  }

  private drawPeg(g: CanvasRenderingContext2D, o: Extract<Obstacle, { k: 'peg' }>) {
    if (o.style === 'light') {
      const grad = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 3)
      grad.addColorStop(0, 'rgba(255, 225, 150, 0.7)')
      grad.addColorStop(1, 'rgba(255, 225, 150, 0)')
      g.fillStyle = grad
      g.beginPath()
      g.arc(o.x, o.y, o.r * 3, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#ffe7a3'
      g.beginPath()
      g.arc(o.x, o.y, o.r, 0, Math.PI * 2)
      g.fill()
      return
    }
    // 지팡이 사탕 핀: 흰 원 + 빨간 사선 줄무늬
    g.save()
    g.beginPath()
    g.arc(o.x, o.y, o.r, 0, Math.PI * 2)
    g.fillStyle = '#fbf3e4'
    g.fill()
    g.clip()
    g.strokeStyle = '#c4343f'
    g.lineWidth = o.r * 0.55
    for (const d of [-1, 0, 1]) {
      g.beginPath()
      g.moveTo(o.x - o.r + d * o.r * 0.9, o.y + o.r)
      g.lineTo(o.x + o.r + d * o.r * 0.9, o.y - o.r)
      g.stroke()
    }
    g.restore()
  }

  private drawBumper(g: CanvasRenderingContext2D, o: Extract<Obstacle, { k: 'bumper' }>) {
    const [hi, lo] = BUMPER[o.tone]
    const grad = g.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.1, o.x, o.y, o.r)
    grad.addColorStop(0, hi)
    grad.addColorStop(1, lo)
    g.fillStyle = grad
    g.beginPath()
    g.arc(o.x, o.y, o.r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#d9b867'
    g.fillRect(o.x - o.r * 0.22, o.y - o.r * 1.15, o.r * 0.44, o.r * 0.25)
    g.fillStyle = 'rgba(255, 255, 255, 0.55)'
    g.beginPath()
    g.ellipse(o.x - o.r * 0.35, o.y - o.r * 0.38, o.r * 0.24, o.r * 0.16, -0.6, 0, Math.PI * 2)
    g.fill()
  }

  private drawGift(g: CanvasRenderingContext2D, o: Extract<Obstacle, { k: 'gift' }>) {
    const [box, ribbon] = TONES[o.tone]
    g.save()
    g.translate(o.x, o.y)
    g.rotate(o.a)
    g.fillStyle = box
    g.fillRect(-o.hw, -o.hh, o.hw * 2, o.hh * 2)
    g.fillStyle = ribbon
    const rw = Math.max(0.08, o.hw * 0.28)
    g.fillRect(-rw / 2, -o.hh, rw, o.hh * 2)
    g.fillRect(-o.hw, -rw / 2, o.hw * 2, rw)
    g.fillStyle = 'rgba(0, 0, 0, 0.18)'
    g.fillRect(-o.hw, o.hh * 0.55, o.hw * 2, o.hh * 0.45)
    g.restore()
  }

  /** 슬링샷: 빨강 · 흰 줄무늬 고무줄 + 양 끝 금색 기둥 */
  private drawKicker(g: CanvasRenderingContext2D, o: Extract<Obstacle, { k: 'kicker' }>) {
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(o.a[0], o.a[1])
    g.lineTo(o.b[0], o.b[1])
    g.strokeStyle = '#fbf3e4'
    g.lineWidth = 0.32
    g.setLineDash([])
    g.stroke()
    g.strokeStyle = '#c4343f'
    g.setLineDash([0.3, 0.3])
    g.stroke()
    g.setLineDash([])
    g.fillStyle = '#e9cf86'
    for (const [x, y] of [o.a, o.b]) {
      g.beginPath()
      g.arc(x, y, 0.22, 0, Math.PI * 2)
      g.fill()
    }
  }

  /** 굴뚝: 벽돌 몸통 + 눈 덮인 테두리 + 안쪽 불빛 + 물음표 */
  private drawChimney(g: CanvasRenderingContext2D, o: Extract<Obstacle, { k: 'chimney' }>) {
    const { x, y, hw, hh } = o
    const wall = 0.2
    g.fillStyle = '#8e2f2f'
    g.fillRect(x - hw - wall, y - hh, wall, hh * 2 + wall)
    g.fillRect(x + hw, y - hh, wall, hh * 2 + wall)
    g.fillRect(x - hw - wall, y + hh, hw * 2 + wall * 2, wall)
    const grad = g.createLinearGradient(0, y - hh, 0, y + hh)
    grad.addColorStop(0, 'rgba(20, 12, 24, 0.9)')
    grad.addColorStop(1, 'rgba(242, 140, 60, 0.75)')
    g.fillStyle = grad
    g.fillRect(x - hw, y - hh, hw * 2, hh * 2)
    // 눈 덮인 테두리
    g.fillStyle = '#fbfdff'
    for (const ex of [x - hw - wall, x + hw]) {
      g.beginPath()
      g.ellipse(ex + wall / 2, y - hh, wall * 0.9, 0.14, 0, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#ffe39a'
    g.font = `900 0.95px Pretendard, 'Apple SD Gothic Neo', sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('?', x, y + 0.1)
  }

  private drawGoal(g: CanvasRenderingContext2D) {
    const y = GOAL_Y
    const [x0, x1] = corridor(GOAL_Y)
    const n = 8
    const sw = (x1 - x0) / n
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#c4343f' : '#fbf3e4'
      g.fillRect(x0 + i * sw, y - 0.12, sw, 0.24)
    }
    g.fillStyle = '#e9cf86'
    g.font = `800 0.9px Pretendard, 'Apple SD Gothic Neo', sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'bottom'
    g.fillText('도착', COURSE_W / 2, y - 0.5)
  }

  /* ───────── 미니맵 ───────── */

  private drawMinimap(top: number, bottom: number, vl: number, vr: number) {
    const { ctx } = this
    const mh = this.h * 0.82
    const total = GOAL_Y + 6 - TOP_Y
    const ms = mh / total
    const mw = COURSE_W * ms
    const mx = 24
    const my = (this.h - mh) / 2
    if (!this.mini) {
      const c = document.createElement('canvas')
      c.width = Math.ceil(mw * this.dpr)
      c.height = Math.ceil(mh * this.dpr)
      const g = c.getContext('2d')!
      g.setTransform(ms * this.dpr, 0, 0, ms * this.dpr, 0, -TOP_Y * ms * this.dpr)
      g.fillStyle = 'rgba(8, 14, 32, 0.6)'
      g.fillRect(0, TOP_Y, COURSE_W, total)
      g.lineWidth = 0.5
      g.strokeStyle = 'rgba(238, 244, 251, 0.75)'
      for (const o of this.engine.obstacles) {
        if (o.k === 'wall' || o.k === 'kicker') {
          const pts = o.k === 'wall' ? o.pts : [o.a, o.b]
          g.strokeStyle = o.k === 'kicker' ? '#e0606a' : 'rgba(238, 244, 251, 0.75)'
          g.beginPath()
          pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
          g.stroke()
        } else if (o.k !== 'spinner') {
          g.fillStyle = o.k === 'bumper' ? '#e9cf86' : o.k === 'gift' || o.k === 'chimney' ? '#c4434c' : 'rgba(238, 244, 251, 0.6)'
          g.fillRect(o.x - 0.4, o.y - 0.4, 0.8, 0.8)
        } else {
          g.fillStyle = '#d8ecff'
          g.fillRect(o.x - o.len, o.y - 0.25, o.len * 2, 0.5)
        }
      }
      // 도착선
      const [gl, gr] = corridor(GOAL_Y)
      g.fillStyle = '#e9cf86'
      g.fillRect(gl - 1, GOAL_Y - 0.4, gr - gl + 2, 0.8)
      this.mini = c
    }
    this.miniRect = { x: mx, y: my, w: mw, h: mh, s: ms }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.drawImage(this.mini, mx, my, mw, mh)
    // 지금 보이는 범위 (수동 시점이면 하늘색)
    ctx.strokeStyle = this.manual ? 'rgba(160, 210, 255, 0.95)' : 'rgba(255, 227, 154, 0.9)'
    ctx.lineWidth = 1.5
    const l = Math.max(-0.2, vl)
    const r = Math.min(COURSE_W + 0.2, vr)
    ctx.strokeRect(mx + l * ms - 2, my + (top - TOP_Y) * ms, (r - l) * ms + 4, (bottom - top) * ms)
    for (const m of this.engine.marbles) {
      if (m.rank || m.warp) continue
      ctx.fillStyle = '#ffe39a'
      ctx.fillRect(mx + m.x * ms - 1.5, my + (m.y - TOP_Y) * ms - 1.5, 3, 3)
    }
  }
}
