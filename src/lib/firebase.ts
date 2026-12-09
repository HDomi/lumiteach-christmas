import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

// import.meta.env 전체를 변수로 받으면 모든 VITE_ 값이 번들에 통째로 들어가므로 키를 하나씩 읽는다
export const USE_EMULATOR = import.meta.env.VITE_USE_EMULATOR === 'true'
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-lumi-wish'

const config = USE_EMULATOR
  ? {
      apiKey: 'demo-api-key',
      projectId,
      authDomain: `${projectId}.firebaseapp.com`,
      databaseURL: `http://127.0.0.1:9000?ns=${projectId}-default-rtdb`,
      appId: 'demo-app',
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    }

export const app = initializeApp(config)
export const auth = getAuth(app)
export const db = getDatabase(app)

if (USE_EMULATOR) {
  // 휴대폰으로 같은 와이파이에서 접속해도 에뮬레이터에 붙도록 현재 호스트를 쓴다
  const host = location.hostname
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
  connectDatabaseEmulator(db, host, 9000)
}
