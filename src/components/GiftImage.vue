<script setup lang="ts">
// 상품 이미지. 있으면 사진 + 오른쪽 위에 작은 오너먼트 배지, 없거나 깨지면 오너먼트 그림으로 대신한다
import { ref, watch } from 'vue'
import type { Gift } from '../lib/types'
import OrnamentArt from './OrnamentArt.vue'

const props = defineProps<{ src: string | null; gift: Gift }>()
const broken = ref(false)
watch(() => props.src, () => (broken.value = false))
</script>

<template>
  <div class="gift-image">
    <template v-if="src && !broken">
      <img :src="src" :alt="gift.name" loading="lazy" referrerpolicy="no-referrer" @error="broken = true" />
      <span class="badge" aria-hidden="true">
        <OrnamentArt :shape="gift.ornament.shape" :color="gift.ornament.color" />
      </span>
    </template>
    <div v-else class="ph">
      <OrnamentArt :shape="gift.ornament.shape" :color="gift.ornament.color" />
    </div>
  </div>
</template>

<style scoped>
.gift-image {
  position: relative;
  width: 100%;
  overflow: hidden;
  background: radial-gradient(circle at 50% 40%, #24375e, #121d38);
}
img { width: 100%; height: 100%; object-fit: cover; display: block; background: #fff; }
.ph { width: 100%; height: 100%; display: grid; place-items: center; padding: 14%; }
.ph :deep(svg) { width: auto; height: 100%; }
/* 사진 위 오너먼트 배지: 이미지 크기에 맞춰 작게 (목록 카드 ~30px, 큰 화면은 최대 56px) */
.badge {
  position: absolute;
  top: 6%;
  right: 6%;
  width: clamp(26px, 16%, 56px);
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  padding: 3%;
  border-radius: 50%;
  background: rgba(11, 21, 48, 0.72);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(233, 207, 134, 0.35);
  pointer-events: none;
}
.badge :deep(svg) { width: 100%; height: 100%; }
</style>
