<script setup lang="ts">
import { computed } from 'vue'
import EventTitle from '../components/EventTitle.vue'
import { dateTime, dday, won } from '../lib/format'
import { session } from '../lib/session'
import { EVENT_TITLE, RANKS } from '../lib/types'

const s = computed(() => session.settings)
</script>

<template>
  <main class="page">
    <p class="kicker">{{ s.eventTag }}</p>
    <h1 class="page-title"><EventTitle :text="EVENT_TITLE" /> 행사 안내</h1>
    <p class="page-desc">한 해 동안 고생한 루미티치 구성원들과 함께하는 연말 대만찬 & 크리스마스 선물 뽑기!</p>

    <section class="card block">
      <h2>📅 일정</h2>
      <dl class="kv">
        <dt>행사 일시</dt>
        <dd>{{ dateTime(s.eventDate) }}</dd>
        <dt>소원 등록 마감</dt>
        <dd>
          {{ s.deadline ? dateTime(s.deadline) : '별도 공지' }}
          <span v-if="s.deadline" class="pill">{{ s.registrationOpen ? dday(s.deadline) : '마감' }}</span>
        </dd>
      </dl>
    </section>

    <section class="card block">
      <h2>🍽️ 연말 대만찬</h2>
      <p>다양한 맛있는 음식을 한자리에 모아 구성원들과 함께 즐기는 연말 회식이에요.</p>
    </section>

    <section class="card block">
      <h2>🎁 크리스마스 선물 뽑기</h2>
      <ol class="steps">
        <li><strong>참여하기</strong> — 공유받은 초대 링크로 들어와 닉네임을 정해요.</li>
        <li><strong>소원 걸기</strong> — 받고 싶은 선물을 등록하면 트리에 오너먼트로 걸려요.</li>
        <li><strong>선물 구매</strong> — 모금액으로 등록된 소원을 참고해 선물을 사요.</li>
        <li><strong>랜덤 뽑기</strong> — 행사 당일 대형 화면에서 선물을 추첨해요!</li>
      </ol>
      <ul class="rules">
        <li v-if="s.priceCap > 0">선물 가격 상한: <strong>{{ won(s.priceCap) }}</strong></li>
        <li>1인당 등록 개수: <strong>{{ s.maxPerMember > 0 ? `${s.maxPerMember}개` : '제한 없음' }}</strong></li>
        <li>익명으로 걸 수도 있어요 (관리자는 확인 가능)</li>
        <li>실제 결제 · 구매는 사이트 밖에서 진행해요</li>
      </ul>
    </section>

    <section class="card block">
      <h2>💰 직급별 모금액</h2>
      <table class="tbl">
        <thead>
          <tr><th>구분</th><th>1인당 모금액</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in RANKS" :key="r.key">
            <td>{{ r.label }}</td>
            <td>{{ won(r.amount) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <div class="center">
      <RouterLink v-if="session.memberId" to="/register" class="btn btn-primary">🎁 나의 소원 걸기</RouterLink>
      <RouterLink v-else-if="!session.isAdmin" to="/join" class="btn btn-ghost">다른 기기에서 이미 참여했어요</RouterLink>
    </div>
  </main>
</template>

<style scoped>
.kicker { color: var(--text-dim); margin: 8px 0 0; font-size: 13px; letter-spacing: 0.03em; }
.block { margin-bottom: 16px; }
.block h2 { font-size: 18px; margin: 0 0 12px; }
.block p { margin: 0; line-height: 1.7; color: var(--text); }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 10px 18px; margin: 0; }
.kv dt { color: var(--text-dim); }
.kv dd { margin: 0; font-weight: 600; }
.pill { margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: var(--red); font-size: 12px; color: #ffffff; }
.steps { margin: 0 0 14px; padding-left: 20px; line-height: 1.9; }
.rules { margin: 0; padding: 12px 14px 12px 30px; border-radius: 12px; background: rgba(255, 255, 255, 0.04); line-height: 1.8; color: var(--text-dim); }
.tbl { width: 100%; border-collapse: collapse; }
.tbl th, .tbl td { text-align: left; padding: 10px 6px; border-bottom: 1px solid var(--line); }
.tbl th { color: var(--text-dim); font-weight: 600; font-size: 14px; }
.tbl td:last-child, .tbl th:last-child { text-align: right; }
</style>
