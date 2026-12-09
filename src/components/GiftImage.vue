<script setup lang="ts">
// 상품 이미지. 없거나 깨지면 오너먼트 그림으로 대신한다
import { ref, watch } from 'vue'
import type { Gift } from '../lib/types'
import OrnamentArt from './OrnamentArt.vue'

const props = defineProps<{ src: string | null; gift: Gift }>()
const broken = ref(false)
watch(() => props.src, () => (broken.value = false))
</script>

<template>
  <div class="gift-image">
    <img
      v-if="src && !broken"
      :src="src"
      :alt="gift.name"
      loading="lazy"
      referrerpolicy="no-referrer"
      @error="broken = true"
    />
    <div v-else class="ph">
      <OrnamentArt :shape="gift.ornament.shape" :color="gift.ornament.color" />
    </div>
  </div>
</template>

<style scoped>
.gift-image {
  width: 100%;
  overflow: hidden;
  background: radial-gradient(circle at 50% 40%, #24375e, #121d38);
}
img { width: 100%; height: 100%; object-fit: cover; display: block; background: #fff; }
.ph { width: 100%; height: 100%; display: grid; place-items: center; padding: 14%; }
.ph :deep(svg) { width: auto; height: 100%; }
</style>
