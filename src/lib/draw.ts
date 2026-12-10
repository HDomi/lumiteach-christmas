// 추첨 무대에서 쓰는 선물 순서: 비싼 선물이 1등 (같은 값이면 먼저 건 소원이 위)
import type { Gift } from './types'

export const giftPrice = (g: Gift) => g.purchasedPrice ?? g.price

export const byPriceDesc = (gifts: Gift[]) =>
  [...gifts].sort((a, b) => giftPrice(b) - giftPrice(a) || a.createdAt - b.createdAt)
