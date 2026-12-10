<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import OrnamentArt from '../components/OrnamentArt.vue'
import OrnamentPicker from '../components/OrnamentPicker.vue'
import { createGift, subscribeMySlots } from '../lib/api'
import { formatPriceInput, isHttpUrl, parsePrice, won } from '../lib/format'
import { resizeToDataUrl } from '../lib/image'
import { session } from '../lib/session'
import { toast } from '../lib/toast'
import { ORNAMENT_COLORS, ORNAMENT_SHAPES, type Ornament } from '../lib/types'

const router = useRouter()
const s = computed(() => session.settings)

const usedSlots = ref<Record<string, string>>({})
let unsub: (() => void) | null = null
watch(
  () => session.memberId,
  (mid) => {
    unsub?.()
    unsub = mid ? subscribeMySlots(mid, (v) => (usedSlots.value = v)) : null
  },
  { immediate: true },
)
onBeforeUnmount(() => unsub?.())

const myCount = computed(() => Object.keys(usedSlots.value).length)
const limitReached = computed(() => s.value.maxPerMember > 0 && myCount.value >= s.value.maxPerMember)
const closed = computed(() => !s.value.registrationOpen || (s.value.deadline > 0 && Date.now() > s.value.deadline))

const pickRandom = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
const form = reactive({
  name: '',
  price: '',
  url: '',
  message: '',
  anonymous: false,
  imageMode: 'none' as 'none' | 'upload' | 'url',
  imageUrl: '',
  imageData: '',
  ornament: { shape: pickRandom(ORNAMENT_SHAPES), color: pickRandom(ORNAMENT_COLORS) } as Ornament,
})
/** 참여할 때 고른 내 오너먼트. 예전 참여자(오너먼트 없음)만 여기서 고른다 */
const myOrnament = computed(() => session.member?.ornament ?? null)
const touched = reactive<Record<string, boolean>>({})
const busy = ref(false)
const imgBusy = ref(false)

const price = computed(() => parsePrice(form.price))
const errors = computed(() => {
  const e: Record<string, string> = {}
  if (!form.name.trim()) e.name = '상품명을 입력해 주세요'
  else if (form.name.trim().length > 60) e.name = '60자 이내로 입력해 주세요'
  if (Number.isNaN(price.value) || price.value <= 0) e.price = '가격을 숫자로 입력해 주세요'
  else if (s.value.priceCap > 0 && price.value > s.value.priceCap) e.price = `가격 상한은 ${won(s.value.priceCap)}이에요`
  if (!form.url.trim()) e.url = '구매 링크를 입력해 주세요'
  else if (!isHttpUrl(form.url)) e.url = 'http:// 또는 https:// 로 시작하는 링크만 돼요'
  if (form.imageMode === 'url' && form.imageUrl.trim() && !isHttpUrl(form.imageUrl)) e.imageUrl = '이미지 주소가 올바르지 않아요'
  if (form.message.length > 300) e.message = '300자 이내로 적어 주세요'
  return e
})
const valid = computed(() => !Object.keys(errors.value).length)

function onPrice(e: Event) {
  form.price = formatPriceInput((e.target as HTMLInputElement).value)
}

async function setImage(file: File) {
  imgBusy.value = true
  try {
    form.imageData = await resizeToDataUrl(file)
  } catch {
    toast('이미지를 읽지 못했어요. 다른 사진을 골라 주세요.', 'error')
  } finally {
    imgBusy.value = false
  }
}

function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (file) setImage(file)
}

/* 클립보드: 버튼으로 읽거나, '사진 올리기'가 열려 있을 때 ⌘/Ctrl+V 로 붙여 넣는다 */
async function pasteFromClipboard() {
  if (!navigator.clipboard?.read) {
    toast('이 브라우저에서는 버튼으로 붙여 넣을 수 없어요. ⌘/Ctrl+V 로 붙여 넣어 주세요.', 'error', 4000)
    return
  }
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'))
      if (!type) continue
      const blob = await item.getType(type)
      return setImage(new File([blob], 'clipboard', { type }))
    }
    toast('클립보드에 이미지가 없어요. 이미지를 복사한 뒤 다시 눌러 주세요.', 'error', 4000)
  } catch {
    toast('클립보드를 읽지 못했어요. 권한을 허용하거나 ⌘/Ctrl+V 로 붙여 넣어 주세요.', 'error', 4000)
  }
}

function onPaste(e: ClipboardEvent) {
  if (form.imageMode !== 'upload') return
  // 글자 입력 칸에 글자를 붙여 넣는 건 그대로 둔다
  const t = e.target as HTMLElement | null
  if (t?.closest('input, textarea, [contenteditable]')) return
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
  if (!file) return
  e.preventDefault()
  setImage(file)
}
onMounted(() => document.addEventListener('paste', onPaste))
onBeforeUnmount(() => document.removeEventListener('paste', onPaste))

async function submit() {
  ;['name', 'price', 'url', 'imageUrl', 'message'].forEach((k) => (touched[k] = true))
  if (!valid.value || !session.memberId || !session.member) return
  busy.value = true
  try {
    const id = await createGift({
      memberId: session.memberId,
      nickname: session.member.nickname,
      usedSlots: usedSlots.value,
      settings: s.value,
      input: {
        name: form.name,
        price: price.value,
        url: form.url,
        message: form.message,
        anonymous: form.anonymous,
        ornament: myOrnament.value ?? form.ornament,
        imageUrl: form.imageMode === 'url' ? form.imageUrl : undefined,
        imageData: form.imageMode === 'upload' && form.imageData ? form.imageData : undefined,
      },
    })
    toast('🎄 트리에 소원이 걸렸어요!', 'gift')
    router.push({ name: 'main', query: { focus: id } })
  } catch (e) {
    const m = (e as Error).message
    toast(
      m === 'LIMIT_REACHED'
        ? '등록할 수 있는 개수를 다 썼어요'
        : '등록하지 못했어요. 마감 · 가격 상한 · 개수 제한을 확인해 주세요.',
      'error',
      4500,
    )
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="page">
    <RouterLink to="/" class="back">← 트리로</RouterLink>
    <h1 class="page-title">🎁 나의 소원 걸기</h1>
    <p class="page-desc">
      받고 싶은 선물을 트리에 걸어 주세요.
      <template v-if="s.priceCap > 0"> 가격 상한 <strong>{{ won(s.priceCap) }}</strong>.</template>
      <template v-if="s.maxPerMember > 0"> 1인당 <strong>{{ s.maxPerMember }}개</strong>까지 ({{ myCount }}개 등록함).</template>
    </p>

    <div v-if="closed" class="card center">소원 등록이 마감되었어요.</div>
    <div v-else-if="limitReached" class="card center">
      등록할 수 있는 {{ s.maxPerMember }}개를 모두 걸었어요 🎉
      <RouterLink to="/gifts" class="btn btn-ghost btn-block mt">내가 건 선물 보기</RouterLink>
    </div>

    <form v-else class="card" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="name">상품명<span class="req">*</span></label>
        <input id="name" v-model="form.name" class="input" maxlength="60" placeholder="예: 무선 충전기" @blur="touched.name = true" />
        <span v-if="touched.name && errors.name" class="err">{{ errors.name }}</span>
      </div>

      <div class="field">
        <label for="price">상품 가격<span class="req">*</span></label>
        <div class="suffix">
          <input id="price" :value="form.price" class="input" inputmode="numeric" placeholder="29,900" @input="onPrice" @blur="touched.price = true" />
          <span>원</span>
        </div>
        <span v-if="touched.price && errors.price" class="err">{{ errors.price }}</span>
      </div>

      <div class="field">
        <label for="url">상품 구매 링크<span class="req">*</span></label>
        <input id="url" v-model="form.url" class="input" type="url" inputmode="url" placeholder="https://www.coupang.com/..." @blur="touched.url = true" />
        <span class="hint">쿠팡 등 쇼핑몰 상품 페이지 주소를 붙여 넣어 주세요.</span>
        <span v-if="touched.url && errors.url" class="err">{{ errors.url }}</span>
      </div>

      <div class="field">
        <label>상품 이미지 <span class="muted">(선택)</span></label>
        <div class="chip-row">
          <button type="button" :class="['chip', { on: form.imageMode === 'none' }]" @click="form.imageMode = 'none'">없음</button>
          <button type="button" :class="['chip', { on: form.imageMode === 'upload' }]" @click="form.imageMode = 'upload'">사진 올리기</button>
          <button type="button" :class="['chip', { on: form.imageMode === 'url' }]" @click="form.imageMode = 'url'">이미지 주소</button>
        </div>
        <div v-if="form.imageMode === 'upload'" class="upload">
          <div class="upload-row">
            <label class="drop">
              <input type="file" accept="image/*" class="sr-only" @change="onFile" />
              <img v-if="form.imageData" :src="form.imageData" alt="미리보기" />
              <span v-else>{{ imgBusy ? '줄이는 중…' : '눌러서 사진 고르기' }}</span>
            </label>
            <div class="upload-side">
              <button type="button" class="btn btn-ghost btn-sm" :disabled="imgBusy" @click="pasteFromClipboard">클립보드에서 붙여넣기</button>
            </div>
          </div>
          <span class="hint">복사한 이미지는 ⌘/Ctrl+V 로 바로 붙여 넣어도 돼요. 자동으로 작게 줄여서 올려요.</span>
        </div>
        <div v-else-if="form.imageMode === 'url'">
          <input v-model="form.imageUrl" class="input" type="url" placeholder="https://...jpg" @blur="touched.imageUrl = true" />
          <span v-if="touched.imageUrl && errors.imageUrl" class="err">{{ errors.imageUrl }}</span>
        </div>
      </div>

      <div class="field">
        <label for="msg">소원 메시지 <span class="muted">(선택)</span></label>
        <textarea id="msg" v-model="form.message" class="input" maxlength="300" placeholder="이 선물을 받고 싶은 이유를 적어 주세요" />
        <span class="hint right">{{ form.message.length }}/300</span>
      </div>

      <div v-if="myOrnament" class="field">
        <label>내 오너먼트</label>
        <div class="mine">
          <span class="mine-art"><OrnamentArt :shape="myOrnament.shape" :color="myOrnament.color" /></span>
          <span class="hint">참여할 때 고른 오너먼트로 트리에 걸려요.</span>
        </div>
      </div>
      <div v-else class="field">
        <label>오너먼트 디자인</label>
        <OrnamentPicker v-model="form.ornament" />
      </div>

      <label class="toggle anon">
        <input v-model="form.anonymous" type="checkbox" />
        <span>
          익명으로 걸기
          <small class="muted">트리에 '익명'으로 보여요 (관리자는 확인 가능)</small>
        </span>
      </label>

      <button class="btn btn-primary btn-block big" :disabled="busy || imgBusy">
        {{ busy ? '거는 중…' : `${form.anonymous ? '익명' : session.member?.nickname}(으)로 소원 걸기` }}
      </button>
    </form>
  </main>
</template>

<style scoped>
.back { color: var(--gold); text-decoration: none; font-size: 14px; }
.suffix { display: flex; align-items: center; gap: 10px; }
.suffix span { color: var(--text-dim); }
.err { color: #ff9c8f; font-size: 12.5px; }
.right { text-align: right; }
.upload { display: flex; flex-direction: column; gap: 6px; }
.upload-row { display: flex; align-items: flex-end; gap: 12px; flex-wrap: wrap; }
.upload-side { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.drop {
  display: grid;
  place-items: center;
  width: 140px;
  height: 140px;
  border-radius: 14px;
  border: 1px dashed var(--line);
  background: rgba(6, 12, 28, 0.45);
  cursor: pointer;
  overflow: hidden;
  color: var(--text-dim);
  font-size: 13px;
  text-align: center;
}
.drop img { width: 100%; height: 100%; object-fit: cover; }
.anon { margin: 6px 0 20px; align-items: flex-start; }
.anon small { display: block; font-size: 12.5px; margin-top: 2px; }
.big { font-size: 17px; padding: 16px; }
.mt { margin-top: 14px; }
.mine { display: flex; align-items: center; gap: 14px; }
.mine-art { width: 52px; flex: none; }
</style>
