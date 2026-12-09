// 업로드 이미지를 작게 줄여 data URL 로 만든다 (Cloud Storage 없이 DB 에 저장, 약 20~40KB)
import { fetchGiftImage } from './api'

export async function resizeToDataUrl(file: File, max = 360, quality = 0.8): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('NOT_IMAGE')
  const bitmap = await createImageBitmap(file).catch(() => null)
  const src: CanvasImageSource & { width: number; height: number } = bitmap ?? (await loadImg(file))
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  const w = Math.max(1, Math.round(src.width * scale))
  const h = Math.max(1, Math.round(src.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(src, 0, 0, w, h)
  bitmap?.close()
  let url = canvas.toDataURL('image/webp', quality)
  // WebP 인코딩을 못 하는 브라우저는 PNG 를 돌려주므로 JPEG 로 다시
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', quality)
  if (url.length > 380_000) url = canvas.toDataURL('image/jpeg', 0.6)
  return url
}

function loadImg(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('BAD_IMAGE'))
    img.src = URL.createObjectURL(file)
  })
}

/* 선물 이미지 캐시 (목록 · 팝업이 같은 이미지를 다시 받지 않게) */
const cache = new Map<string, Promise<string | null>>()
export function giftImage(id: string): Promise<string | null> {
  let p = cache.get(id)
  if (!p) {
    p = fetchGiftImage(id).catch(() => null)
    cache.set(id, p)
  }
  return p
}
