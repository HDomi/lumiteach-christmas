<script setup lang="ts">
// TV 추첨 연출: spinning 동안 이름이 빠르게 돌고, revealed 가 되면 당첨자 + 선물 공개
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { DrawState } from '../lib/api'
import { won } from '../lib/format'
import { giftImage } from '../lib/image'
import type { Gift } from '../lib/types'
import GiftImage from './GiftImage.vue'

const props = defineProps<{ state: DrawState; gifts: Gift[] }>()
const cur = computed(() => props.state.current)
const gift = computed(() => props.gifts.find((g) => g.id === cur.value?.giftId) ?? null)
const winner = computed(() => props.state.participants.find((p) => p.id === cur.value?.participantId)?.name ?? '')

const rolling = ref('')
let timer = 0
function startRoll() {
  stopRoll()
  const names = props.state.participants.map((p) => p.name)
  if (!names.length) return
  let i = 0
  const tick = () => {
    rolling.value = names[i++ % names.length]
    timer = window.setTimeout(tick, 70 + Math.random() * 40)
  }
  tick()
}
function stopRoll() {
  window.clearTimeout(timer)
}

const img = ref<string | null>(null)
watch(
  () => [cur.value?.phase, cur.value?.round] as const,
  async ([phase]) => {
    if (phase === 'spinning') startRoll()
    else stopRoll()
    const g = gift.value
    img.value = g?.imageUrl ?? null
    if (g?.hasImage) img.value = await giftImage(g.id)
  },
  { immediate: true },
)
onBeforeUnmount(stopRoll)

const confetti = Array.from({ length: 60 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 12) * 0.12}s`,
  dur: `${2.6 + (i % 5) * 0.4}s`,
  color: ['#e9cf86', '#a63a43', '#f4e7c5', '#5fae78', '#86b3e6'][i % 5],
  rot: `${(i * 47) % 360}deg`,
}))
</script>

<template>
  <Transition name="ov">
    <div v-if="cur" class="overlay">
      <p class="round">{{ cur.round }}번째 선물 뽑기</p>

      <template v-if="cur.phase === 'spinning'">
        <div class="box">🎁</div>
        <p class="roll">{{ rolling }}</p>
        <p class="hint">두근두근…</p>
      </template>

      <template v-else>
        <div class="confetti" aria-hidden="true">
          <i v-for="(c, i) in confetti" :key="i" :style="{ left: c.left, animationDelay: c.delay, animationDuration: c.dur, background: c.color, rotate: c.rot }" />
        </div>
        <p class="winner">🎉 {{ winner }} 🎉</p>
        <div v-if="gift" class="gift">
          <GiftImage :src="img" :gift="gift" class="img" />
          <div>
            <p class="gname">{{ gift.name }}</p>
            <p class="gprice">{{ won(gift.purchasedPrice ?? gift.price) }}</p>
            <p class="gby">{{ gift.anonymous ? '익명' : gift.displayName }}님의 소원이었어요</p>
          </div>
        </div>
      </template>
    </div>
  </Transition>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2vh;
  background: radial-gradient(ellipse at 50% 45%, rgba(20, 34, 70, 0.88), rgba(3, 7, 18, 0.96));
  text-align: center;
  overflow: hidden;
}
.round { margin: 0; font-size: 2.4vh; letter-spacing: 0.1em; color: var(--gold); }
.box { font-size: 18vh; animation: shake 0.45s ease-in-out infinite; filter: drop-shadow(0 0 40px rgba(255, 210, 120, 0.5)); }
@keyframes shake {
  0%, 100% { transform: rotate(-6deg) scale(1); }
  50% { transform: rotate(6deg) scale(1.06); }
}
.roll { margin: 0; font-size: 9vh; font-weight: 800; color: var(--cream); min-height: 1.2em; }
.hint { margin: 0; color: var(--text-dim); font-size: 2.4vh; }
.winner {
  margin: 0;
  font-size: 11vh;
  font-weight: 900;
  color: #fff1cf;
  text-shadow: 0 0 40px rgba(255, 210, 120, 0.7);
  animation: pop 0.7s cubic-bezier(0.3, 1.6, 0.5, 1) both;
}
@keyframes pop {
  from { transform: scale(0.3); opacity: 0; }
}
.gift {
  display: flex;
  align-items: center;
  gap: 3vh;
  padding: 2.4vh 3vh;
  border-radius: 3vh;
  background: rgba(244, 231, 197, 0.1);
  border: 1px solid var(--line);
  animation: up 0.6s 0.4s ease-out both;
  text-align: left;
}
@keyframes up {
  from { transform: translateY(4vh); opacity: 0; }
}
.img { width: 22vh; height: 22vh; border-radius: 2vh; }
.gname { margin: 0 0 1vh; font-size: 4.6vh; font-weight: 800; max-width: 50vw; word-break: keep-all; }
.gprice { margin: 0 0 1vh; font-size: 3.4vh; color: var(--gold); font-weight: 700; }
.gby { margin: 0; font-size: 2.2vh; color: var(--text-dim); }
.confetti { position: absolute; inset: 0; pointer-events: none; }
.confetti i {
  position: absolute;
  top: -4vh;
  width: 1.2vh;
  height: 2vh;
  border-radius: 2px;
  animation: fall linear infinite;
}
@keyframes fall {
  to { transform: translateY(110vh) rotate(720deg); }
}
.ov-enter-active, .ov-leave-active { transition: opacity 0.4s ease; }
.ov-enter-from, .ov-leave-to { opacity: 0; }
</style>
