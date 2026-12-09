// 마우스 · 기기 기울기 · 자동(TV) 입력을 -1..1 시차 값 하나로 모은다 (앱 전체 공유)
import { reactive } from 'vue'

export const parallax = reactive({ x: 0, y: 0, mode: 'pointer' as 'pointer' | 'tilt' | 'auto' })

let started = false
let autoRaf = 0
const clamp = (v: number) => Math.max(-1, Math.min(1, v))

function onPointer(e: PointerEvent) {
  if (parallax.mode !== 'pointer' || e.pointerType === 'touch') return
  parallax.x = clamp((e.clientX / window.innerWidth) * 2 - 1)
  parallax.y = clamp((e.clientY / window.innerHeight) * 2 - 1)
}

function onTilt(e: DeviceOrientationEvent) {
  if (e.gamma == null || e.beta == null) return
  if (parallax.mode === 'auto') return
  parallax.mode = 'tilt'
  parallax.x = clamp(e.gamma / 25)
  parallax.y = clamp((e.beta - 45) / 25)
}

export function startParallax() {
  if (started) return
  started = true
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('deviceorientation', onTilt, { passive: true })
}

/** iOS 는 사용자 탭 안에서 권한을 받아야 기울기 값을 준다 */
export async function requestTiltPermission() {
  const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
  if (typeof D?.requestPermission !== 'function') return
  try {
    await D.requestPermission()
  } catch {
    /* 거부해도 마우스 · 자동 시차로 동작 */
  }
}

/** TV: 입력이 없으니 천천히 원을 그리며 움직인다 */
export function setAutoParallax(on: boolean) {
  cancelAnimationFrame(autoRaf)
  if (!on) {
    parallax.mode = 'pointer'
    return
  }
  parallax.mode = 'auto'
  const t0 = performance.now()
  const loop = (t: number) => {
    const s = (t - t0) / 1000
    parallax.x = Math.sin(s * 0.12) * 0.7
    parallax.y = Math.sin(s * 0.09 + 1) * 0.35
    autoRaf = requestAnimationFrame(loop)
  }
  autoRaf = requestAnimationFrame(loop)
}
