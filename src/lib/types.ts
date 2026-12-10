export const ORNAMENT_SHAPES = ['ball', 'bell', 'star', 'gift', 'drop'] as const
export const ORNAMENT_COLORS = ['red', 'gold', 'green', 'pink', 'cream', 'blue'] as const
export type OrnamentShape = (typeof ORNAMENT_SHAPES)[number]
export type OrnamentColor = (typeof ORNAMENT_COLORS)[number]

export const SHAPE_LABEL: Record<OrnamentShape, string> = {
  ball: '방울',
  bell: '종',
  star: '별',
  gift: '선물상자',
  drop: '물방울',
}
export const COLOR_LABEL: Record<OrnamentColor, string> = {
  red: '레드',
  gold: '골드',
  green: '그린',
  pink: '핑크',
  cream: '크림',
  blue: '블루',
}

export interface Ornament {
  shape: OrnamentShape
  color: OrnamentColor
}

/** 행사명: 관리자 설정이 아니라 코드에 고정 (美 는 붓글씨로 강조, EventTitle.vue) */
export const EVENT_TITLE = '루美친 크리스마스'

export interface Settings {
  eventTag: string
  eventSubtitle: string
  /** 행사 일시 (ms, 0 = 미정) */
  eventDate: number
  /** 등록 마감 (ms, 0 = 없음) */
  deadline: number
  registrationOpen: boolean
  /** 가격 상한 (원, 0 = 없음) */
  priceCap: number
  /** 1인당 최대 등록 개수 (0 = 제한 없음) */
  maxPerMember: number
  /** TV 화면 QR 에 쓸 초대 코드 */
  qrInviteCode: string
  showInviteQr: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  eventTag: '2026 CHRISTMAS & YEAR-END PARTY',
  eventSubtitle: '루미들아, 오늘은 서버내리자',
  eventDate: 0,
  deadline: 0,
  registrationOpen: true,
  priceCap: 0,
  maxPerMember: 0,
  qrInviteCode: '',
  showInviteQr: false,
}

/** 1인당 개수 제한이 0(없음)일 때 허용하는 슬롯 수 */
export const UNLIMITED_SLOTS = 99

export interface Gift {
  id: string
  name: string
  price: number
  url: string
  imageUrl?: string
  hasImage: boolean
  message?: string
  anonymous: boolean
  displayName?: string
  ornament: Ornament
  createdAt: number
  purchased: boolean
  purchasedPrice?: number
}

export interface GiftInput {
  name: string
  price: number
  url: string
  imageUrl?: string
  imageData?: string
  message?: string
  anonymous: boolean
  ornament: Ornament
}

export interface Member {
  id: string
  nickname: string
  joinedAt: number
  createdBy: string
  inviteCode: string
  /** 트리에 걸리는 내 오너먼트 (참여할 때 고른다. 예전 참여자는 없을 수 있다) */
  ornament?: Ornament
}

export interface MemberPrivate {
  realName: string
  pin: string
}

export interface GiftOwner {
  memberId: string
  slot: string
}

export interface Invite {
  code: string
  active: boolean
  createdAt: number
  expiresAt: number
  label?: string
}

export interface Display {
  code: string
  active: boolean
  createdAt: number
  label?: string
}

export const RANKS = [
  { key: 'intern', label: '인턴', amount: 10000 },
  { key: 'staff', label: '평사원', amount: 20000 },
  { key: 'lead', label: '팀장', amount: 30000 },
  { key: 'director', label: '실장', amount: 40000 },
  { key: 'ceo', label: '대표', amount: 50000 },
] as const
export type RankKey = (typeof RANKS)[number]['key']
export type BudgetCounts = Record<RankKey, number>
