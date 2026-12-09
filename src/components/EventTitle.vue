<script setup lang="ts">
// 행사명 표시. 한자(예: 루美친)는 붓글씨 폰트(Ma Shan Zheng)로 금색 강조한다.
// 폰트는 제목에 실제로 쓰인 한자만 Google Fonts 에서 잘라 받는다 (글자당 수 KB).
import { computed, watchEffect } from 'vue'

const props = defineProps<{ text: string }>()

const HAN = /(\p{Script=Han}+)/u
const parts = computed(() =>
  props.text
    .split(HAN)
    .filter(Boolean)
    .map((t) => ({ t, han: HAN.test(t) })),
)

const loaded = new Set<string>()
watchEffect(() => {
  const chars = [...new Set(props.text.match(/\p{Script=Han}/gu) ?? [])].filter((c) => !loaded.has(c))
  if (!chars.length) return
  chars.forEach((c) => loaded.add(c))
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = `https://fonts.googleapis.com/css2?family=Ma+Shan+Zheng&display=swap&text=${encodeURIComponent(chars.join(''))}`
  document.head.appendChild(link)
})
</script>

<template>
  <span class="event-title" :aria-label="text">
    <template v-for="(p, i) in parts" :key="i">
      <span v-if="p.han" class="han" aria-hidden="true">{{ p.t }}</span>
      <span v-else aria-hidden="true">{{ p.t }}</span>
    </template>
  </span>
</template>

<style scoped>
.han {
  display: inline-block;
  font-family: 'Ma Shan Zheng', 'Kaiti SC', 'STKaiti', serif;
  font-weight: 400;
  font-size: 1.32em;
  line-height: 1;
  /* 한글과 기준선을 맞추고 붓글씨 느낌으로 살짝 기울인다. 글자 여백이 넓어 양옆을 당긴다 */
  transform: translateY(0.04em) rotate(-4deg);
  margin: 0 -0.1em 0 -0.06em;
  color: var(--gold);
  text-shadow: 0 0 0.35em rgba(233, 207, 134, 0.45);
}
</style>
