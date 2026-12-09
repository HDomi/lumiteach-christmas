// 공유 링크 (GitHub Pages 의 base 경로 + 해시 라우팅)
const base = () => `${location.origin}${import.meta.env.BASE_URL}`
export const inviteLink = (code: string) => `${base()}#/join/${code}`
export const tvLink = (code: string) => `${base()}#/tv/${code}`

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
