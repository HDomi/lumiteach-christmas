export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`

/** 입력창의 '29,900' 같은 문자열을 숫자로 */
export const parsePrice = (s: string) => {
  const digits = s.replace(/[^0-9]/g, '')
  return digits ? Number(digits) : NaN
}

export const formatPriceInput = (s: string) => {
  const n = parsePrice(s)
  return Number.isNaN(n) ? '' : n.toLocaleString('ko-KR')
}

const DAY = 86_400_000

/** 마감까지 남은 날 표시: D-7, D-DAY, 마감 */
export function dday(deadline: number, now = Date.now()): string {
  if (!deadline) return '상시'
  if (now > deadline) return '마감'
  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  const startOfDeadline = new Date(deadline).setHours(0, 0, 0, 0)
  const days = Math.round((startOfDeadline - startOfToday) / DAY)
  return days === 0 ? 'D-DAY' : `D-${days}`
}

export function dateTime(ms: number): string {
  if (!ms) return '미정'
  const d = new Date(ms)
  const w = '일월화수목금토'[d.getDay()]
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${w}) ${hh}:${mm}`
}

/** datetime-local 입력값 <-> ms */
export const toLocalInput = (ms: number) => {
  if (!ms) return ''
  const d = new Date(ms)
  const off = d.getTimezoneOffset() * 60_000
  return new Date(ms - off).toISOString().slice(0, 16)
}
export const fromLocalInput = (s: string) => (s ? new Date(s).getTime() : 0)

export const isHttpUrl = (s: string) => {
  try {
    const u = new URL(s.trim())
    return (u.protocol === 'http:' || u.protocol === 'https:') && !/\s/.test(s.trim())
  } catch {
    return false
  }
}

/** 닉네임 → /nicknames 키 (보안 규칙의 toLowerCase().replace(' ', '') 와 같아야 한다) */
export const nicknameKey = (nickname: string) => nickname.toLowerCase().replaceAll(' ', '')

export const NICKNAME_FORBIDDEN = /[.$#[\]/]/
