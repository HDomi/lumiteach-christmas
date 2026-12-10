import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router'
import { canView, session, startSession, whenProfileReady } from './lib/session'

declare module 'vue-router' {
  interface RouteMeta {
    /** 참여자 · TV · 어드민만 */
    view?: boolean
    /** 참여 등록한 사람만 */
    member?: boolean
    /** 헤더 · 앞쪽 눈 숨김 (TV) */
    bare?: boolean
    title?: string
  }
}

// 예전에 나간 해시 링크(…/#/join/코드)를 일반 경로(…/join/코드)로 옮긴다
if (location.hash.startsWith('#/')) {
  history.replaceState(history.state, '', import.meta.env.BASE_URL + location.hash.slice(2))
}

export const router = createRouter({
  // GitHub Pages 는 경로 재작성이 없어 빌드 때 index.html 을 404.html 로 복사해 깊은 경로도 앱이 뜨게 한다
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/', name: 'main', component: () => import('./pages/MainPage.vue') },
    { path: '/guide', name: 'guide', component: () => import('./pages/GuidePage.vue'), meta: { title: '행사 안내' } },
    { path: '/join/:code?', name: 'join', component: () => import('./pages/JoinPage.vue'), meta: { title: '참여하기' } },
    {
      path: '/register',
      name: 'register',
      component: () => import('./pages/RegisterPage.vue'),
      meta: { member: true, title: '소원 걸기' },
    },
    { path: '/gifts', name: 'gifts', component: () => import('./pages/GiftListPage.vue'), meta: { view: true, title: '선물 목록' } },
    {
      path: '/gifts/:id',
      name: 'gift',
      component: () => import('./pages/GiftDetailPage.vue'),
      meta: { view: true, title: '선물 상세' },
    },
    { path: '/admin', name: 'admin', component: () => import('./pages/AdminPage.vue'), meta: { title: '관리자' } },
    { path: '/tv/:code', name: 'tv', component: () => import('./pages/TvPage.vue'), meta: { bare: true } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to: RouteLocationNormalized) => {
  startSession()
  if (!to.meta.view && !to.meta.member) return true
  await whenProfileReady()
  if (to.meta.member && !session.memberId) return { name: session.viewer || session.isAdmin ? 'main' : 'join' }
  if (to.meta.view && !canView.value) return { name: 'main' }
  return true
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · 루미의 소원 트리` : '루미의 소원 트리'
})
