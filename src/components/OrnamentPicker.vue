<script setup lang="ts">
import { COLOR_LABEL, ORNAMENT_COLORS, ORNAMENT_SHAPES, SHAPE_LABEL, type Ornament } from '../lib/types'
import OrnamentArt from './OrnamentArt.vue'

const model = defineModel<Ornament>({ required: true })
const SWATCH: Record<string, string> = {
  red: '#c4434c',
  gold: '#e6c46b',
  green: '#4f9a6a',
  pink: '#eaa5b4',
  cream: '#f5e6c4',
  blue: '#6f9fd8',
}
</script>

<template>
  <div class="picker">
    <div class="preview" aria-hidden="true">
      <div class="swing"><OrnamentArt :shape="model.shape" :color="model.color" /></div>
    </div>
    <div class="opts">
      <div class="chip-row" role="radiogroup" aria-label="오너먼트 모양">
        <button
          v-for="s in ORNAMENT_SHAPES"
          :key="s"
          type="button"
          role="radio"
          :aria-checked="model.shape === s"
          :class="['chip', 'shape', { on: model.shape === s }]"
          @click="model = { ...model, shape: s }"
        >
          <span class="mini"><OrnamentArt :shape="s" :color="model.color" /></span>{{ SHAPE_LABEL[s] }}
        </button>
      </div>
      <div class="swatches" role="radiogroup" aria-label="오너먼트 색상">
        <button
          v-for="c in ORNAMENT_COLORS"
          :key="c"
          type="button"
          role="radio"
          :aria-checked="model.color === c"
          :aria-label="COLOR_LABEL[c]"
          :title="COLOR_LABEL[c]"
          :class="['swatch', { on: model.color === c }]"
          :style="{ background: SWATCH[c] }"
          @click="model = { ...model, color: c }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.picker { display: grid; grid-template-columns: 110px 1fr; gap: 16px; align-items: center; }
.preview {
  height: 130px;
  border-radius: 16px;
  background: radial-gradient(circle at 50% 45%, rgba(255, 214, 140, 0.16), rgba(6, 12, 28, 0.5) 70%);
  display: grid;
  place-items: start center;
  padding-top: 10px;
}
.swing { width: 72px; transform-origin: 50% 0; animation: swing 2.4s ease-in-out infinite alternate; }
@keyframes swing { from { rotate: -7deg; } to { rotate: 7deg; } }
.shape { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px 6px 8px; }
.mini { width: 20px; display: inline-block; }
.swatches { display: flex; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
.swatch { width: 32px; height: 32px; border-radius: 50%; border: 3px solid transparent; cursor: pointer; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25); }
.swatch.on { border-color: var(--cream); transform: scale(1.1); }
@media (max-width: 420px) {
  .picker { grid-template-columns: 1fr; }
  .preview { height: 110px; }
}
</style>
