// 트리 뒤(back) · 앞(front) 의 three.js 레이어.
// back: 밤하늘, 별, 달, 안쪽으로 좁아지는 눈 덮인 거리(건물 · 가로등), 멀리 에펠탑, 내리는 눈
// front: 트리 앞을 지나가는 크고 흐릿한 눈송이 (클릭은 통과)
import * as THREE from 'three'
import { buildStreet, type StreetHandle } from './street'

export interface SnowSceneOptions {
  layer: 'back' | 'front'
  lowPower: boolean
  reducedMotion: boolean
}

const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uHeight;
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aScale;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * aSpeed + uHeight * 0.5, uHeight) - uHeight * 0.5;
    p.x += sin(uTime * 0.55 + aPhase) * 0.7 * aScale;
    p.z += cos(uTime * 0.35 + aPhase) * 0.4;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * aScale * uPixelRatio * (12.0 / -mv.z);
    vAlpha = clamp(aScale, 0.35, 1.0);
  }
`
const SNOW_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform float uSoft;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.5 * uSoft, 0.5, d);
    if (a < 0.01) discard;
    gl_FragColor = vec4(1.0, 0.99, 0.96, a * vAlpha * uOpacity);
  }
`
const STAR_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aScale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aScale * uPixelRatio;
    vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.6 + aScale * 0.3) + aPhase));
  }
`
const STAR_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.1, 0.5, d);
    gl_FragColor = vec4(1.0, 0.95, 0.82, a * vAlpha * 0.85);
  }
`

/** 같은 속성을 가진 인덱스 없는 지오메트리들을 하나로 이어 붙인다 (addons 없이) */
function mergeGeometries(list: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (!list.length) return null
  const names = Object.keys(list[0].attributes)
  if (list.some((g) => Object.keys(g.attributes).length !== names.length || names.some((n) => !g.attributes[n]))) return null
  const out = new THREE.BufferGeometry()
  for (const n of names) {
    const size = list[0].attributes[n].itemSize
    const total = list.reduce((sum, g) => sum + g.attributes[n].count * size, 0)
    const arr = new Float32Array(total)
    let off = 0
    for (const g of list) {
      const a = g.attributes[n].array as Float32Array
      arr.set(a.subarray(0, g.attributes[n].count * size), off)
      off += g.attributes[n].count * size
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, size))
  }
  out.computeBoundingSphere()
  return out
}

/**
 * 움직이지 않는 메시(집 · 지붕 · 가로등 · 교회 …)를 재질별로 하나의 지오메트리로 합친다.
 * 수백 번이던 그리기 호출이 재질 수(수십 번)로 줄어든다. 장면의 직계 자식 Mesh 만 대상으로 하고,
 * 인스턴스 · 점 · 스프라이트 · 그룹(에펠탑)은 그대로 둔다.
 */
function bakeStatic(scene: THREE.Scene) {
  scene.updateMatrixWorld(true)
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const baked: THREE.Mesh[] = []
  const push = (mat: THREE.Material, g: THREE.BufferGeometry) => {
    const keepUv = !!(mat as THREE.MeshBasicMaterial).map
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && keepUv)) g.deleteAttribute(k)
    g.clearGroups()
    const list = buckets.get(mat)
    if (list) list.push(g)
    else buckets.set(mat, [g])
  }
  for (const o of scene.children) {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) continue
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld)
    if (Array.isArray(m.material)) {
      const mats = m.material
      const groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }]
      for (const grp of groups) {
        const mat = mats[grp.materialIndex ?? 0]
        if (!mat) continue
        const sub = new THREE.BufferGeometry()
        for (const [k, a] of Object.entries(g.attributes)) {
          const attr = a as THREE.BufferAttribute
          const end = Math.min(grp.start + grp.count, attr.count)
          sub.setAttribute(k, new THREE.BufferAttribute((attr.array as Float32Array).slice(grp.start * attr.itemSize, end * attr.itemSize), attr.itemSize))
        }
        push(mat, sub)
      }
      g.dispose()
    } else push(m.material, g)
    baked.push(m)
  }
  for (const m of baked) scene.remove(m)
  for (const [mat, list] of buckets) {
    const merged = mergeGeometries(list)
    // 속성이 안 맞아 못 합치면 하나씩 그대로 그린다 (사라지지 않게)
    for (const g of merged ? [merged] : list) {
      const mesh = new THREE.Mesh(g, mat)
      mesh.matrixAutoUpdate = false
      scene.add(mesh)
    }
    if (merged) list.forEach((g) => g.dispose())
  }
}

/** 결정적 의사난수 (매번 같은 배경이 나오도록) */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 원형 그라데이션 텍스처. 캔버스 그라데이션은 브라우저가 디더링해서 크게 키우면 얼룩이 보이므로 직접 계산한다 */
function radialTexture(rgb: [number, number, number], alpha: number, size = 128) {
  const data = new Uint8Array(size * size * 4)
  const h = size / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x + 0.5 - h, y + 0.5 - h) / h)
      const a = Math.pow(1 - d, 2) * alpha
      const i = (y * size + x) * 4
      data[i] = rgb[0]
      data[i + 1] = rgb[1]
      data[i + 2] = rgb[2]
      data[i + 3] = Math.round(a * 255)
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** 밤하늘 세로 그라데이션 (위: 짙은 남색 → 아래: 도시 불빛이 번진 푸른색) */
function skyTexture() {
  const stops: [number, [number, number, number]][] = [
    [0, [4, 9, 21]],
    [0.45, [11, 21, 48]],
    [0.8, [26, 42, 79]],
    [1, [34, 53, 94]],
  ]
  const h = 512
  const data = new Uint8Array(h * 4)
  for (let y = 0; y < h; y++) {
    const t = 1 - y / (h - 1) // DataTexture 는 아래부터 채워진다
    let i = 0
    while (i < stops.length - 2 && t > stops[i + 1][0]) i++
    const [t0, c0] = stops[i]
    const [t1, c1] = stops[i + 1]
    const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
    for (let c = 0; c < 3; c++) data[y * 4 + c] = Math.round(c0[c] + (c1[c] - c0[c]) * k)
    data[y * 4 + 3] = 255
  }
  const tex = new THREE.DataTexture(data, 1, h, THREE.RGBAFormat)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

export class SnowScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2500)
  private uniforms: { uTime: { value: number } }[] = []
  private bokeh: { sprite: THREE.Sprite; base: THREE.Vector3; phase: number; speed: number; baseOpacity: number; still?: boolean }[] = []
  private street: StreetHandle | null = null
  /** 레이어별 카메라 기준 위치 · 바라보는 점 */
  private camBase = new THREE.Vector3(0, 0, 20)
  private lookAt = new THREE.Vector3(0, 0, -30)
  private parallaxK = new THREE.Vector2(2.2, 1.2)
  private disposables: { dispose(): void }[] = []
  private raf = 0
  private running = false
  /** 일시정지: 마지막 장면을 그대로 두고 그리기 루프를 멈춘다 (탭 복귀 때도 다시 돌지 않음) */
  private paused = false
  private last = 0
  private time = 0
  private target = new THREE.Vector2()
  private current = new THREE.Vector2()
  private ro: ResizeObserver
  private timeScale: number
  /** 프레임 상한 (back 60, front 30). 120Hz 화면에서 두 배로 그리지 않게 */
  private frameMs: number
  /** 렌더 해상도 상한 (픽셀 수). 4K TV · 레티나에서 화면 전체를 원본 해상도로 그리지 않는다 */
  private maxPixels: number
  /** 느리면 해상도를 단계적으로 낮춘다 (한 방향만: 낮췄다 올렸다 반복하며 출렁이지 않게) */
  private quality = 1
  private slowFrames = 0
  private sampledFrames = 0
  private lastRender = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: SnowSceneOptions,
  ) {
    const front = opts.layer === 'front'
    this.frameMs = 1000 / (front || opts.lowPower ? 30 : 60)
    // 앞 눈송이는 크고 흐릿해서 낮은 해상도로 충분하다
    this.maxPixels = front ? 600_000 : opts.lowPower ? 1_000_000 : 2_100_000
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: front,
      // 픽셀 상한 때문에 실제 렌더 배율이 낮아지면 계단이 보이므로, 배율이 1.5 미만이면 MSAA 를 켠다
      antialias: !front && !opts.lowPower && this.pixelRatioFor(canvas.clientWidth || 1, canvas.clientHeight || 1) < 1.5,
      powerPreference: opts.lowPower ? 'low-power' : 'high-performance',
      stencil: false,
      depth: !front,
    })
    this.renderer.setPixelRatio(this.pixelRatioFor(canvas.clientWidth || 1, canvas.clientHeight || 1))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    if (opts.layer === 'front') this.renderer.setClearColor(0x000000, 0)
    if (opts.layer === 'back') {
      // 거리 한가운데, 사람 눈높이보다 조금 위에서 거리 안쪽을 본다
      this.camBase.set(0, 2.6, 16)
      this.lookAt.set(0, 7.5, -110)
      this.parallaxK.set(1.6, 0.6)
    }
    this.camera.position.copy(this.camBase)
    this.timeScale = opts.reducedMotion ? 0.25 : 1

    if (opts.layer === 'back') {
      this.buildBack()
      bakeStatic(this.scene)
    } else this.buildFront()

    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(canvas)
    this.resize()
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  /** -1..1 범위의 시차 입력 */
  setParallax(x: number, y: number) {
    this.target.set(x, y)
  }

  start() {
    if (this.running || this.paused) return
    this.running = true
    this.last = performance.now()
    this.lastRender = 0
    const loop = (t: number) => {
      if (!this.running) return
      this.raf = requestAnimationFrame(loop)
      // 프레임 상한: 아직 차례가 아니면 건너뛴다 (2ms 여유)
      if (t - this.lastRender < this.frameMs - 2) return
      const gap = this.lastRender ? t - this.lastRender : this.frameMs
      this.lastRender = t
      const dt = Math.min((t - this.last) / 1000, 0.05)
      this.last = t
      this.tick(dt)
      this.adapt(gap)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }

  /** 완전 일시정지 / 재개. 멈출 때 현재 시차 위치로 한 장만 그려 둔다 */
  setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    if (paused) {
      this.stop()
      this.current.copy(this.target)
      this.tick(0)
    } else {
      this.start()
    }
  }

  dispose() {
    this.stop()
    this.ro.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose()
    })
    this.disposables.forEach((d) => d.dispose())
    this.renderer.dispose()
  }

  private onVisibility = () => {
    if (document.hidden) this.stop()
    else this.start()
  }

  /** 기기 배율 · 픽셀 수 상한 · 품질 단계를 함께 고려한 렌더 배율 */
  private pixelRatioFor(w: number, h: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.lowPower ? 1.25 : 1.75)
    const cap = Math.sqrt(this.maxPixels / Math.max(1, w * h))
    return Math.max(0.35, Math.min(dpr, cap) * this.quality)
  }

  /** 2초 정도 프레임 간격을 보고, 목표보다 많이 느리면 해상도를 15% 낮춘다 (최저 55%) */
  private adapt(gap: number) {
    if (this.quality <= 0.55) return
    this.sampledFrames++
    if (gap > this.frameMs * 1.35) this.slowFrames++
    if (this.sampledFrames < 90) return
    const slow = this.slowFrames / this.sampledFrames > 0.3
    this.sampledFrames = 0
    this.slowFrames = 0
    if (!slow) return
    this.quality = Math.max(0.55, this.quality * 0.85)
    this.resize()
  }

  private resize() {
    const w = this.canvas.clientWidth || 1
    const h = this.canvas.clientHeight || 1
    this.renderer.setPixelRatio(this.pixelRatioFor(w, h))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // 세로 화면에서는 시야를 넓혀 언덕 · 별이 잘리지 않게
    const portrait = w / h < 0.8
    this.camera.fov = this.opts.layer === 'back' ? (portrait ? 72 : 52) : portrait ? 58 : 45
    this.camera.updateProjectionMatrix()
    for (const u of this.uniforms) {
      const pr = (u as unknown as { uPixelRatio?: { value: number } }).uPixelRatio
      if (pr) pr.value = this.renderer.getPixelRatio()
    }
    // 크기가 바뀌면 캔버스가 비워지므로 멈춘 상태에서도 한 장 다시 그린다
    if (this.paused) this.tick(0)
  }

  private tick(dt: number) {
    this.time += dt * this.timeScale
    for (const u of this.uniforms) u.uTime.value = this.time

    // 시차: 부드럽게 따라가기
    this.current.lerp(this.target, 1 - Math.pow(0.0015, dt))
    this.camera.position.set(
      this.camBase.x + this.current.x * this.parallaxK.x,
      this.camBase.y - this.current.y * this.parallaxK.y,
      this.camBase.z,
    )
    this.camera.lookAt(this.lookAt)

    this.street?.update(this.time)
    for (const b of this.bokeh) {
      if (b.still) {
        ;(b.sprite.material as THREE.SpriteMaterial).opacity = b.baseOpacity * (0.88 + 0.12 * Math.sin(this.time * b.speed * 3 + b.phase))
        continue
      }
      b.sprite.position.y = b.base.y + Math.sin(this.time * b.speed + b.phase) * 0.6
      b.sprite.position.x = b.base.x + Math.cos(this.time * b.speed * 0.7 + b.phase) * 0.4
      ;(b.sprite.material as THREE.SpriteMaterial).opacity = b.baseOpacity * (0.6 + 0.4 * Math.sin(this.time * b.speed * 1.6 + b.phase))
    }

    this.renderer.render(this.scene, this.camera)
  }

  private snow(count: number, box: { w: number; h: number; zMin: number; zMax: number; y?: number }, size: number, opacity: number, soft: number, seed: number, speed: [number, number]) {
    const r = rng(seed)
    const pos = new Float32Array(count * 3)
    const aSpeed = new Float32Array(count)
    const aPhase = new Float32Array(count)
    const aScale = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (r() - 0.5) * box.w
      pos[i * 3 + 1] = (r() - 0.5) * box.h
      pos[i * 3 + 2] = box.zMin + r() * (box.zMax - box.zMin)
      aSpeed[i] = speed[0] + r() * (speed[1] - speed[0])
      aPhase[i] = r() * Math.PI * 2
      aScale[i] = 0.4 + r() * 0.9
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1))
    geo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1))
    geo.setAttribute('aScale', new THREE.BufferAttribute(aScale, 1))
    const uniforms = {
      uTime: { value: 0 },
      uHeight: { value: box.h },
      uSize: { value: size },
      uPixelRatio: { value: this.renderer.getPixelRatio() },
      uOpacity: { value: opacity },
      uSoft: { value: soft },
    }
    this.uniforms.push(uniforms)
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
    })
    const pts = new THREE.Points(geo, mat)
    pts.frustumCulled = false
    pts.position.y = box.y ?? 0
    this.scene.add(pts)
  }

  private buildFront() {
    const n = this.opts.lowPower ? 18 : 36
    this.snow(n, { w: 30, h: 22, zMin: 6, zMax: 13 }, 5.5, 0.55, 0.15, 7, [0.6, 1.2])
  }

  private buildBack() {
    const lp = this.opts.lowPower
    const sky = skyTexture()
    this.disposables.push(sky)
    this.scene.background = sky
    const pointUniforms = { uTime: { value: 0 }, uPixelRatio: { value: this.renderer.getPixelRatio() } }
    this.uniforms.push(pointUniforms)

    // 별 (도시 불빛 때문에 듬성듬성, 하늘 높은 곳)
    {
      const r = rng(11)
      const count = lp ? 70 : 140
      const pos = new Float32Array(count * 3)
      const aPhase = new Float32Array(count)
      const aScale = new Float32Array(count)
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (r() - 0.5) * 2400
        pos[i * 3 + 1] = 250 + r() * 1100
        pos[i * 3 + 2] = -1400
        aPhase[i] = r() * Math.PI * 2
        aScale[i] = 1 + r() * 1.8
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      geo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1))
      geo.setAttribute('aScale', new THREE.BufferAttribute(aScale, 1))
      const mat = new THREE.ShaderMaterial({
        uniforms: pointUniforms,
        vertexShader: STAR_VERT,
        fragmentShader: STAR_FRAG,
        transparent: true,
        depthWrite: false,
        fog: false,
      })
      const stars = new THREE.Points(geo, mat)
      stars.frustumCulled = false
      this.scene.add(stars)
    }

    // 달
    {
      const tex = radialTexture([200, 220, 255], 0.38)
      this.disposables.push(tex)
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: false }))
      glow.position.set(-520, 640, -1500)
      glow.scale.set(520, 520, 1)
      this.scene.add(glow)
      const moon = new THREE.Mesh(
        new THREE.CircleGeometry(46, 48),
        new THREE.MeshBasicMaterial({ color: 0xe9efff, transparent: true, opacity: 0.92, fog: false }),
      )
      moon.position.set(-520, 640, -1495)
      moon.lookAt(this.camBase)
      this.scene.add(moon)
    }

    const r = rng(2026)
    this.street = buildStreet(this.scene, r, lp, pointUniforms)

    // 가로등 불빛 번짐
    {
      const tex = radialTexture([255, 205, 130], 0.9, 64)
      this.disposables.push(tex)
      for (const p of this.street.lamps) {
        const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })
        const s = new THREE.Sprite(mat)
        s.position.copy(p)
        s.scale.set(2.8, 2.8, 1)
        this.scene.add(s)
        this.bokeh.push({ sprite: s, base: p.clone(), phase: r() * 6.28, speed: 0.9 + r() * 0.6, baseOpacity: 0.8, still: true })
      }
    }

    // 눈: 거리 위 넓게 + 카메라 가까이
    this.snow(lp ? 360 : 820, { w: 22, h: 26, zMin: -90, zMax: -8, y: 11 }, 2.2, 0.65, 0.2, 31, [0.9, 2.0])
    this.snow(lp ? 110 : 240, { w: 12, h: 12, zMin: -8, zMax: 10, y: 4 }, 2.4, 0.8, 0.25, 41, [0.8, 1.6])
  }
}

export function detectLowPower() {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const smallScreen = Math.min(screen.width, screen.height) < 600
  return smallScreen || (nav.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4
}

export function supportsWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
