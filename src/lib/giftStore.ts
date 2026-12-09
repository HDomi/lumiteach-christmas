// 선물 목록 실시간 구독 (화면 여러 곳이 공유, 볼 권한이 생기면 붙고 잃으면 끊는다)
import { ref, watch } from 'vue'
import { subscribeGifts } from './api'
import { canView, session } from './session'
import type { Gift } from './types'

export const gifts = ref<Gift[]>([])
export const giftsReady = ref(false)
export const giftsError = ref<string | null>(null)

let unsub: (() => void) | null = null
let started = false

let retryTimer = 0

function connect(attempt = 0) {
  unsub?.()
  unsub = null
  window.clearTimeout(retryTimer)
  if (!canView.value) {
    gifts.value = []
    giftsReady.value = false
    return
  }
  unsub = subscribeGifts(
    (g) => {
      gifts.value = g
      giftsReady.value = true
      giftsError.value = null
    },
    (e) => {
      // 방금 참여해서 권한 기록이 서버에 아직 확정되지 않았을 수 있다 → 잠시 뒤 다시
      giftsError.value = e.message
      if (attempt < 5 && canView.value) retryTimer = window.setTimeout(() => connect(attempt + 1), 800 * (attempt + 1))
      else giftsReady.value = true
    },
  )
}

export function useGiftStore() {
  if (!started) {
    started = true
    watch(
      () => [canView.value, session.uid] as const,
      () => {
        giftsReady.value = false
        connect()
      },
      { immediate: true },
    )
  }
  return { gifts, giftsReady, giftsError }
}
