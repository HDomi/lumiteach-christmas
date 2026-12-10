// 눈 내리는 밤, 동화 속 작은 마을의 좁은 골목 (1점 투시로 안쪽으로 좁아진다)
// 거리 쪽을 향한 뾰족한 박공지붕 집들, 눈 덮인 지붕, 굴뚝 연기, 목조 골조와 덧창, 벽 등불,
// 골목 끝 마을 교회 첨탑, 아주 멀리 반짝이는 에펠탑. 단위는 미터, 카메라는 -z 방향을 본다.
import * as THREE from 'three'

type Rand = () => number

const STREET_HALF = 7.5 // 골목 절반 폭 (돌길 + 좁은 보도)
const SIDEWALK = 1.4
const NEAR_Z = 6
const WARM = [0xf2c26e, 0xeeb055, 0xf5d395, 0xe9a656, 0xffd9a0]

export interface StreetHandle {
  update(time: number): void
  lamps: THREE.Vector3[]
}

function radial(rgb: [number, number, number], alpha: number, size = 64) {
  const data = new Uint8Array(size * size * 4)
  const h = size / 2
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot(x + 0.5 - h, y + 0.5 - h) / h)
      const i = (y * size + x) * 4
      data[i] = rgb[0]
      data[i + 1] = rgb[1]
      data[i + 2] = rgb[2]
      data[i + 3] = Math.round(Math.pow(1 - d, 2) * alpha * 255)
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

type Inst = { pos: THREE.Vector3; scale: THREE.Vector3 }
interface Win {
  pos: THREE.Vector3
  w: number
  h: number
  side: number
  lit: boolean
  color: number
}

/** 오래된 유럽 마을 집들 */
function buildHouses(scene: THREE.Scene, r: Rand, farZ: number) {
  // 밤에 푸르게 가라앉은 파스텔 외벽 (오커 · 벽돌 · 초록 · 파랑 · 크림)
  const wallColors = [0x6b5a44, 0x6a4440, 0x46604f, 0x4a5a72, 0x6f6655, 0x5b4a5e, 0x725a3c]
  const wallMats = wallColors.map((c) => new THREE.MeshLambertMaterial({ color: c }))
  const sideMat = new THREE.MeshLambertMaterial({ color: 0x2a3048 })
  const roofSnow = new THREE.MeshLambertMaterial({ color: 0xb9c8e6, side: THREE.DoubleSide })
  const snowMat = new THREE.MeshLambertMaterial({ color: 0xd2ddf2 })
  const timberMat = new THREE.MeshLambertMaterial({ color: 0x2b201c })
  const shutterMats = [0x23402f, 0x2c3d5c, 0x5a2b2b].map((c) => new THREE.MeshLambertMaterial({ color: c }))
  const doorMat = new THREE.MeshLambertMaterial({ color: 0x2e2018 })
  const eaveMat = new THREE.MeshLambertMaterial({ color: 0x1c2032 })

  const unit = new THREE.BoxGeometry(1, 1, 1)
  const timber: Inst[] = []
  const sills: Inst[] = []
  const eaves: Inst[] = []
  const chimneys: Inst[] = []
  const shutters: { inst: Inst; mat: number }[] = []
  const doors: Inst[] = []
  const windows: Win[] = []
  const smokeOrigins: THREE.Vector3[] = []
  const wallLamps: THREE.Vector3[] = []

  for (const side of [-1, 1]) {
    let z = NEAR_Z + (side > 0 ? 2.5 : 0)
    while (z > farZ) {
      const len = 5.5 + r() * 3.5
      const floors = 2 + (r() < 0.45 ? 1 : 0)
      const groundH = 3.1
      const floorH = 2.7
      const h = groundH + (floors - 1) * floorH + r() * 0.6
      const depth = 9
      // 집마다 벽면이 조금씩 들쭉날쭉 (오래된 골목 느낌)
      const jog = (r() - 0.5) * 0.5
      const xIn = side * (STREET_HALF + jog)
      const cz = z - len / 2
      const wall = wallMats[Math.floor(r() * wallMats.length)]
      const L = len - 0.12

      const body = new THREE.Mesh(unit, side < 0 ? [wall, sideMat, snowMat, sideMat, sideMat, sideMat] : [sideMat, wall, snowMat, sideMat, sideMat, sideMat])
      body.scale.set(depth, h, L)
      body.position.set(xIn + side * (depth / 2), h / 2, cz)
      scene.add(body)

      const frontGable = r() < 0.68
      const over = 0.35
      if (frontGable) {
        // 거리 쪽으로 박공(삼각형)이 보이는 가파른 지붕: 단면(z-y) 삼각형을 x 방향으로 밀어낸다
        const roofH = L * (0.62 + r() * 0.25)
        const tri = new THREE.Shape()
        tri.moveTo(-over, 0)
        tri.lineTo(L + over, 0)
        tri.lineTo(L / 2, roofH)
        tri.closePath()
        // 박공 벽 (외벽색)
        const gableGeo = new THREE.ShapeGeometry(tri)
        const gable = new THREE.Mesh(gableGeo, wall)
        gable.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2
        gable.position.set(xIn - side * 0.02, h, side < 0 ? z - 0.06 : z - L - 0.06)
        scene.add(gable)
        // 지붕 (눈 덮임): 두 경사면
        const slopeLen = Math.hypot(L / 2 + over, roofH)
        const ang = Math.atan2(roofH, L / 2 + over)
        for (const dir of [-1, 1]) {
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(depth + 0.6, slopeLen), roofSnow)
          plane.rotation.order = 'YXZ'
          // 경사면의 위쪽 방향이 용마루를 향하도록 x 축으로 기울인다
          plane.rotation.x = dir > 0 ? ang - Math.PI / 2 : Math.PI / 2 - ang
          plane.position.set(
            xIn + side * (depth / 2 - 0.3),
            h + roofH / 2,
            cz + dir * ((L / 2 + over) / 2),
          )
          scene.add(plane)
        }
        // 처마 (어두운 테두리)
        eaves.push({ pos: new THREE.Vector3(xIn - side * 0.12, h + 0.05, cz), scale: new THREE.Vector3(0.25, 0.22, L + over * 2) })
        // 박공의 둥근 다락창
        windows.push({ pos: new THREE.Vector3(xIn - side * 0.05, h + roofH * 0.38, cz), w: 0.75, h: 0.9, side, lit: r() < 0.5, color: WARM[Math.floor(r() * WARM.length)] })
        // 굴뚝 + 연기
        if (r() < 0.75) {
          const cx = xIn + side * (2.5 + r() * 4)
          const cy = h + roofH * 0.7
          chimneys.push({ pos: new THREE.Vector3(cx, cy + 0.9, cz + (r() - 0.5) * L * 0.3), scale: new THREE.Vector3(0.8, 2.2, 0.8) })
          smokeOrigins.push(new THREE.Vector3(cx, cy + 2.1, cz))
        }
      } else {
        // 처마가 거리를 향한 지붕 (도머 창)
        const roofH = depth * (0.5 + r() * 0.15)
        const tri = new THREE.Shape()
        tri.moveTo(-over, 0)
        tri.lineTo(depth + over, 0)
        tri.lineTo(depth / 2, roofH)
        tri.closePath()
        const geo = new THREE.ExtrudeGeometry(tri, { depth: L, bevelEnabled: false })
        const roof = new THREE.Mesh(geo, [sideMat, roofSnow]) // 0: 양 끝 삼각형, 1: 경사면
        roof.scale.x = side
        roof.position.set(xIn, h, z - L - 0.06)
        scene.add(roof)
        eaves.push({ pos: new THREE.Vector3(xIn - side * 0.3, h + 0.05, cz), scale: new THREE.Vector3(0.3, 0.22, L) })
        for (let dz = z - 1.6; dz > z - L + 1.2; dz -= 2.6) {
          windows.push({ pos: new THREE.Vector3(xIn + side * 1.35, h + 1.3, dz), w: 0.7, h: 0.9, side, lit: r() < 0.4, color: WARM[Math.floor(r() * WARM.length)] })
        }
        if (r() < 0.8) {
          const cx = xIn + side * depth * 0.5
          chimneys.push({ pos: new THREE.Vector3(cx, h + roofH + 0.6, z - 1 - r() * (L - 2)), scale: new THREE.Vector3(0.9, 2.0, 0.9) })
          smokeOrigins.push(new THREE.Vector3(cx, h + roofH + 1.7, z - L / 2))
        }
      }

      // 목조 골조 (일부 집)
      const halfTimber = r() < 0.35
      const fx = xIn - side * 0.06
      if (halfTimber) {
        for (let f = 1; f < floors; f++) timber.push({ pos: new THREE.Vector3(fx, groundH + (f - 1) * floorH, cz), scale: new THREE.Vector3(0.12, 0.22, L) })
        timber.push({ pos: new THREE.Vector3(fx, h / 2, z - 0.15), scale: new THREE.Vector3(0.12, h, 0.22) })
        timber.push({ pos: new THREE.Vector3(fx, h / 2, z - L + 0.15), scale: new THREE.Vector3(0.12, h, 0.22) })
      }

      // 창문 (작은 격자창 2~3개씩) + 덧창 + 창턱 눈
      const cols = len > 7.5 ? 3 : 2
      const pitch = L / cols
      const shutterMat = r() < 0.45 ? Math.floor(r() * shutterMats.length) : -1
      const doorCol = Math.floor(r() * cols)
      for (let f = 0; f < floors; f++) {
        const y0 = f === 0 ? 0.9 : groundH + (f - 1) * floorH + 0.65
        for (let c = 0; c < cols; c++) {
          const wz = z - pitch * (c + 0.5)
          if (f === 0 && c === doorCol) {
            doors.push({ pos: new THREE.Vector3(xIn - side * 0.05, 1.15, wz), scale: new THREE.Vector3(0.12, 2.3, 1.1) })
            windows.push({ pos: new THREE.Vector3(xIn - side * 0.07, 2.55, wz), w: 1.0, h: 0.35, side, lit: true, color: 0xffd08a })
            if (r() < 0.5) wallLamps.push(new THREE.Vector3(xIn - side * 0.35, 2.7, wz - 0.95))
            continue
          }
          const ww = f === 0 && r() < 0.35 ? 1.6 : 0.95 // 가끔 가게 진열창
          const wh = f === 0 ? 1.5 : 1.3
          const lit = r() < (f === 0 ? 0.6 : 0.45)
          windows.push({ pos: new THREE.Vector3(xIn - side * 0.04, y0 + wh / 2, wz), w: ww, h: wh, side, lit, color: WARM[Math.floor(r() * WARM.length)] })
          sills.push({ pos: new THREE.Vector3(xIn - side * 0.12, y0 - 0.05, wz), scale: new THREE.Vector3(0.26, 0.12, ww + 0.25) })
          if (shutterMat >= 0) {
            for (const d of [-1, 1]) {
              shutters.push({ inst: { pos: new THREE.Vector3(xIn - side * 0.07, y0 + wh / 2, wz + d * (ww / 2 + 0.28)), scale: new THREE.Vector3(0.1, wh, 0.45) }, mat: shutterMat })
            }
          }
        }
      }
      z -= len
    }
  }

  const addInst = (list: Inst[], mat: THREE.Material) => {
    if (!list.length) return
    const mesh = new THREE.InstancedMesh(unit, mat, list.length)
    const m = new THREE.Matrix4()
    list.forEach((b, i) => mesh.setMatrixAt(i, m.compose(b.pos, new THREE.Quaternion(), b.scale)))
    mesh.instanceMatrix.needsUpdate = true
    scene.add(mesh)
  }
  addInst(timber, timberMat)
  addInst(sills, snowMat)
  addInst(eaves, eaveMat)
  addInst(chimneys, sideMat)
  addInst(doors, doorMat)
  shutterMats.forEach((mat, i) => addInst(shutters.filter((s) => s.mat === i).map((s) => s.inst), mat))
  // 굴뚝 위 눈
  addInst(chimneys.map((c) => ({ pos: c.pos.clone().setY(c.pos.y + c.scale.y / 2 + 0.06), scale: new THREE.Vector3(c.scale.x + 0.1, 0.14, c.scale.z + 0.1) })), snowMat)

  // 창문: 인스턴스 하나 (밝게)
  const winMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), windows.length)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const c = new THREE.Color()
  const unlit = 0x1a2036
  windows.forEach((w, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (w.side < 0 ? 1 : -1) * Math.PI / 2)
    m.compose(w.pos, q, new THREE.Vector3(w.w, w.h, 1))
    winMesh.setMatrixAt(i, m)
    winMesh.setColorAt(i, c.set(w.lit ? w.color : unlit))
  })
  winMesh.instanceMatrix.needsUpdate = true
  if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true
  scene.add(winMesh)

  // 창살 (십자 격자): 불 켜진 창 위에 어두운 가는 선
  const bars: Inst[] = []
  windows.forEach((w) => {
    if (w.h < 0.6) return
    const x = w.pos.x - w.side * 0.01
    bars.push({ pos: new THREE.Vector3(x, w.pos.y, w.pos.z), scale: new THREE.Vector3(0.02, w.h, 0.07) })
    bars.push({ pos: new THREE.Vector3(x, w.pos.y + w.h * 0.08, w.pos.z), scale: new THREE.Vector3(0.02, 0.07, w.w) })
  })
  addInst(bars, timberMat)

  return { winMesh, windows, unlit, smokeOrigins, wallLamps }
}

/** 골목 끝 마을 교회 */
function buildChurch(scene: THREE.Scene, x: number, z: number) {
  const wall = new THREE.MeshLambertMaterial({ color: 0x4d5470 })
  const roof = new THREE.MeshLambertMaterial({ color: 0xb4c3e2, side: THREE.DoubleSide })
  const unit = new THREE.BoxGeometry(1, 1, 1)
  const nave = new THREE.Mesh(unit, wall)
  nave.scale.set(10, 9, 18)
  nave.position.set(x, 4.5, z - 9)
  scene.add(nave)
  const tri = new THREE.Shape()
  tri.moveTo(-0.3, 0)
  tri.lineTo(10.3, 0)
  tri.lineTo(5, 6)
  tri.closePath()
  const r = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 18, bevelEnabled: false }), roof)
  r.position.set(x - 5, 9, z - 18)
  scene.add(r)
  const tower = new THREE.Mesh(unit, wall)
  tower.scale.set(4.4, 20, 4.4)
  tower.position.set(x, 10, z + 1.5)
  scene.add(tower)
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.3, 13, 4), roof)
  spire.rotation.y = Math.PI / 4
  spire.position.set(x, 26.5, z + 1.5)
  scene.add(spire)
  // 십자가
  const cross = new THREE.MeshBasicMaterial({ color: 0xe8d39a })
  const v = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 1.6), cross)
  v.position.set(x, 33.8, z + 1.6)
  scene.add(v)
  const h = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), cross)
  h.position.set(x, 34.1, z + 1.61)
  scene.add(h)
  // 따뜻한 아치 창 · 시계
  const glow = new THREE.MeshBasicMaterial({ color: 0xffc56e })
  const win = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.6), glow)
  win.position.set(x, 13, z + 3.75)
  scene.add(win)
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), glow)
  door.position.set(x, 1.4, z + 3.75)
  scene.add(door)
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.9, 24), new THREE.MeshBasicMaterial({ color: 0xf3e6c4 }))
  clock.position.set(x, 17.5, z + 3.76)
  scene.add(clock)
}

/** 굴뚝 연기 (천천히 피어오르다 흩어진다) */
function buildSmoke(scene: THREE.Scene, origins: THREE.Vector3[], uniforms: { uTime: { value: number }; uPixelRatio: { value: number } }, r: Rand) {
  // 큰 반투명 점이라 겹쳐 그리는 양이 많다: 굴뚝당 개수와 최대 크기를 줄인다
  const per = 14
  const pos: number[] = []
  const phase: number[] = []
  for (const o of origins)
    for (let i = 0; i < per; i++) {
      pos.push(o.x, o.y, o.z)
      phase.push(r() * 7)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aPhase;
      varying float vA;
      void main() {
        float life = 7.0;
        float t = mod(uTime + aPhase, life);
        float k = t / life;
        vec3 p = position;
        p.y += t * 0.9;
        p.x += t * 0.45 + sin(t * 1.3 + aPhase) * 0.25;
        p.z += cos(t * 0.9 + aPhase) * 0.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((45.0 + k * 150.0) * uPixelRatio * (10.0 / -mv.z), 220.0 * uPixelRatio);
        vA = smoothstep(0.0, 0.15, k) * (1.0 - k) * 0.15;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.0, 0.5, d)) * vA;
        if (a < 0.003) discard;
        gl_FragColor = vec4(0.72, 0.78, 0.9, a);
      }
    `,
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  scene.add(pts)
}

/** 에펠탑: 정면 실루엣 + 황금빛 조명 점 (멀리 있어 평면으로 충분) */
function buildEiffel(r: Rand, uniforms: { uTime: { value: number }; uPixelRatio: { value: number } }, lowPower: boolean) {
  const H = 300
  const halfW = (y: number) => 2.2 + 58 * Math.exp((-3.4 * y) / H) - 58 * Math.exp(-3.4) * (y / H)
  const group = new THREE.Group()
  const bodyMat = new THREE.MeshBasicMaterial({ color: 0x4a4260, fog: false })

  // 몸체 (아래 아치를 뚫는다)
  const s = new THREE.Shape()
  const steps = 60
  s.moveTo(-halfW(0), 0)
  for (let i = 1; i <= steps; i++) {
    const y = (i / steps) * H * 0.93
    s.lineTo(-halfW(y), y)
  }
  s.lineTo(-0.8, H * 0.93)
  s.lineTo(-0.3, H)
  s.lineTo(0.3, H)
  s.lineTo(0.8, H * 0.93)
  for (let i = steps; i >= 0; i--) {
    const y = (i / steps) * H * 0.93
    s.lineTo(halfW(y), y)
  }
  s.closePath()
  const arch = new THREE.Path()
  const aw = halfW(0) * 0.62
  arch.moveTo(-aw, -1)
  arch.quadraticCurveTo(-aw * 0.9, H * 0.15, 0, H * 0.16)
  arch.quadraticCurveTo(aw * 0.9, H * 0.15, aw, -1)
  arch.closePath()
  s.holes.push(arch)
  group.add(new THREE.Mesh(new THREE.ShapeGeometry(s, 4), bodyMat))

  // 전망대 층 (가로 띠)
  for (const [fy, ext] of [[0.19, 1.12], [0.39, 1.1], [0.88, 1.4]] as const) {
    const y = H * fy
    const w = halfW(y) * ext
    const band = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, H * 0.018), bodyMat)
    band.position.y = y
    group.add(band)
  }

  // 조명 점: 실루엣 안을 채우고 가장자리를 따라 더 촘촘하게
  const n = lowPower ? 700 : 1500
  const pos: number[] = []
  const phase: number[] = []
  const scale: number[] = []
  let guard = 0
  while (pos.length / 3 < n && guard++ < n * 20) {
    const y = Math.pow(r(), 1.25) * H * 0.95
    const w = halfW(y)
    const edge = r() < 0.55
    const x = edge ? (r() < 0.5 ? -1 : 1) * w * (0.86 + r() * 0.14) : (r() * 2 - 1) * w
    if (y < H * 0.16 && Math.abs(x) < aw * (1 - y / (H * 0.17))) continue
    pos.push(x, y, 0.2)
    phase.push(r() * 100)
    scale.push(1.2 + r() * 1.8)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
  geo.setAttribute('aScale', new THREE.Float32BufferAttribute(scale, 1))
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aPhase;
      attribute float aScale;
      varying float vA;
      varying float vSpark;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // 정각의 반짝임처럼 일부가 순간적으로 하얗게 반짝인다
        float spark = step(0.985, fract(sin(floor(uTime * 6.0) + aPhase) * 43758.5453));
        vSpark = spark;
        vA = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase);
        gl_PointSize = aScale * uPixelRatio * (1.0 + spark * 1.6);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      varying float vSpark;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = 1.0 - smoothstep(0.15, 0.5, d);
        vec3 gold = vec3(1.0, 0.78, 0.38);
        vec3 col = mix(gold, vec3(1.0, 0.98, 0.92), vSpark);
        gl_FragColor = vec4(col, a * (vA * 0.8 + vSpark));
      }
    `,
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  group.add(pts)

  // 탑 뒤 은은한 빛
  const glowTex = radial([255, 196, 110], 0.35, 64)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }))
  glow.scale.set(220, 300, 1)
  glow.position.set(0, H * 0.45, -2)
  group.add(glow)

  // 꼭대기 서치라이트 (천천히 회전)
  const beamGeo = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0)
  const beamTex = (() => {
    const w = 64
    const h = 8
    const data = new Uint8Array(w * h * 4)
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++) {
        const i = (y * w + x) * 4
        const fall = 1 - x / (w - 1)
        const v = 1 - Math.abs(y - (h - 1) / 2) / ((h - 1) / 2)
        data[i] = 255
        data[i + 1] = 236
        data[i + 2] = 190
        data[i + 3] = Math.round(fall * fall * v * 120)
      }
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat)
    t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    return t
  })()
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  )
  beam.scale.set(520, 26, 1)
  beam.position.set(0, H * 0.985, 0.5)
  group.add(beam)

  return { group, beam }
}

export function buildStreet(
  scene: THREE.Scene,
  r: Rand,
  lowPower: boolean,
  pointUniforms: { uTime: { value: number }; uPixelRatio: { value: number } },
): StreetHandle {
  const farZ = lowPower ? -95 : -120
  scene.fog = new THREE.FogExp2(0x1c2b52, lowPower ? 0.02 : 0.017)

  // 빛: 하늘의 푸른 빛 + 달빛
  scene.add(new THREE.HemisphereLight(0x6680c0, 0x0c1122, 1.5))
  const moon = new THREE.DirectionalLight(0xbcd0ff, 1.0)
  moon.position.set(-30, 50, 20)
  scene.add(moon)

  // 바닥: 눈 덮인 골목 + 가운데 발자국 · 바퀴 자국
  const length = NEAR_Z - farZ + 60
  const midZ = (NEAR_Z + farZ) / 2 - 20
  const road = new THREE.Mesh(new THREE.PlaneGeometry(STREET_HALF * 2 + 2, length), new THREE.MeshLambertMaterial({ color: 0x8396bd }))
  road.rotation.x = -Math.PI / 2
  road.position.set(0, 0, midZ)
  scene.add(road)
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.2, length), new THREE.MeshLambertMaterial({ color: 0x5c6d93 }))
  path.rotation.x = -Math.PI / 2
  path.position.set(0.4, 0.01, midZ)
  scene.add(path)
  for (const side of [-1, 1]) {
    const walk = new THREE.Mesh(new THREE.BoxGeometry(SIDEWALK, 0.18, length), new THREE.MeshLambertMaterial({ color: 0xa9b9da }))
    walk.position.set(side * (STREET_HALF - SIDEWALK / 2), 0.09, midZ)
    scene.add(walk)
  }

  const houses = buildHouses(scene, r, farZ)
  buildChurch(scene, -3, farZ - 12)
  if (!lowPower) buildSmoke(scene, houses.smokeOrigins, pointUniforms, r)

  // 가로등 (골목 양쪽 번갈아) + 벽 등불, 바닥에 번지는 불빛
  const lamps: THREE.Vector3[] = []
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x0b0f1a })
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffe2a4 })
  const poolMat = new THREE.MeshBasicMaterial({ map: radial([255, 196, 120], 0.5, 64), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  const poleGeo = new THREE.CylinderGeometry(0.07, 0.11, 3.8, 8)
  const lanternGeo = new THREE.BoxGeometry(0.38, 0.55, 0.38)
  const capGeo = new THREE.ConeGeometry(0.34, 0.34, 4)
  let i = 0
  for (let z = -2; z > farZ + 10; z -= 15, i++) {
    const side = i % 2 ? 1 : -1
    const x = side * (STREET_HALF - 0.7)
    const pole = new THREE.Mesh(poleGeo, poleMat)
    pole.position.set(x, 1.9, z)
    scene.add(pole)
    const lantern = new THREE.Mesh(lanternGeo, lanternMat)
    lantern.position.set(x, 4.05, z)
    scene.add(lantern)
    const cap = new THREE.Mesh(capGeo, poleMat)
    cap.position.set(x, 4.5, z)
    cap.rotation.y = Math.PI / 4
    scene.add(cap)
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), poolMat)
    pool.rotation.x = -Math.PI / 2
    pool.position.set(x - side * 1.2, 0.2, z)
    scene.add(pool)
    lamps.push(new THREE.Vector3(x, 4.05, z))
  }
  const wallLanternGeo = new THREE.BoxGeometry(0.3, 0.42, 0.3)
  for (const p of houses.wallLamps) {
    const l = new THREE.Mesh(wallLanternGeo, lanternMat)
    l.position.copy(p)
    scene.add(l)
    lamps.push(p.clone())
  }

  // 에펠탑: 마을 너머 아주 멀리
  const eiffel = buildEiffel(r, pointUniforms, lowPower)
  eiffel.group.position.set(70, -20, -1000)
  eiffel.group.scale.setScalar(0.85)
  scene.add(eiffel.group)

  // 창문 불이 가끔 켜지고 꺼진다
  let next = 2
  const c = new THREE.Color()
  return {
    lamps,
    update(time: number) {
      eiffel.beam.rotation.y = time * 0.35
      eiffel.beam.rotation.z = Math.sin(time * 0.35) * 0.05
      if (lowPower || time < next) return
      next = time + 0.8 + r() * 2
      const k = Math.floor(r() * houses.windows.length)
      const w = houses.windows[k]
      w.lit = !w.lit
      houses.winMesh.setColorAt(k, c.set(w.lit ? w.color : houses.unlit))
      if (houses.winMesh.instanceColor) houses.winMesh.instanceColor.needsUpdate = true
    },
  }
}
