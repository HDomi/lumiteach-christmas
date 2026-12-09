<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { won } from '../lib/format'
import { giftImage } from '../lib/image'
import type { Gift } from '../lib/types'
import GiftImage from './GiftImage.vue'

const props = defineProps<{ gift: Gift }>()
const emit = defineEmits<{ close: [] }>()
const closeBtn = ref<HTMLButtonElement>()
const imgSrc = ref<string | null>(null)

async function loadImage() {
  imgSrc.value = props.gift.imageUrl ?? null
  if (props.gift.hasImage) imgSrc.value = await giftImage(props.gift.id)
}
watch(() => props.gift.id, loadImage, { immediate: true })

const onKey = (e: KeyboardEvent) => e.key === 'Escape' && emit('close')
onMounted(() => {
  document.addEventListener('keydown', onKey)
  closeBtn.value?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="backdrop" @click.self="emit('close')">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="gift.name">
        <button ref="closeBtn" class="x" type="button" aria-label="닫기" @click="emit('close')">✕</button>
        <GiftImage :src="imgSrc" :gift="gift" class="img" />
        <div class="body">
          <p class="by">{{ gift.anonymous ? '익명의 소원' : `${gift.displayName}님의 소원` }}</p>
          <h2 class="name">{{ gift.name }}</h2>
          <p class="price">{{ won(gift.price) }}</p>
          <p v-if="gift.message" class="msg">“{{ gift.message }}”</p>
          <p v-if="gift.purchased" class="badge">🎁 구매 확정된 선물</p>
          <a class="btn btn-primary btn-block" :href="gift.url" target="_blank" rel="noopener noreferrer">
            상품 구매 페이지 보기 ↗
          </a>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(3, 7, 18, 0.62);
  backdrop-filter: blur(4px);
  animation: fade 0.2s ease;
}
.modal {
  position: relative;
  width: min(100%, 420px);
  max-height: 90dvh;
  overflow: auto;
  border-radius: 22px;
  background: #13203d;
  border: 1px solid var(--line);
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
  animation: pop 0.32s cubic-bezier(0.3, 1.4, 0.5, 1);
}
.x {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 2;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 0;
  background: rgba(10, 20, 16, 0.6);
  cursor: pointer;
}
.img { aspect-ratio: 4 / 3; }
.body { padding: 20px 22px 24px; }
.by { margin: 0; color: var(--gold); font-weight: 600; font-size: 14px; }
.name { margin: 6px 0 4px; font-size: 22px; line-height: 1.35; word-break: keep-all; }
.price { margin: 0 0 14px; font-size: 20px; font-weight: 700; color: var(--cream); }
.msg {
  margin: 0 0 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(244, 231, 197, 0.08);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}
.badge { margin: 0 0 14px; color: #a8e0b9; font-weight: 600; font-size: 14px; }
@keyframes fade { from { opacity: 0; } }
@keyframes pop { from { opacity: 0; transform: translateY(16px) scale(0.96); } }
</style>
