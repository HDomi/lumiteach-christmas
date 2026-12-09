import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getDatabase } from 'firebase/database'

// 개발 · 운영 모두 실제 Firebase 에 붙는다 (구성값: .env.local / GitHub 시크릿).
// import.meta.env 전체를 변수로 받으면 모든 VITE_ 값이 번들에 통째로 들어가므로 키를 하나씩 읽는다
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
if (!config.apiKey || !config.databaseURL) {
  throw new Error('Firebase 구성값이 없습니다. .env.example 을 참고해 .env.local 을 채워 주세요.')
}

export const app = initializeApp(config)
export const auth = getAuth(app)
export const db = getDatabase(app)
