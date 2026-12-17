<template>
  <image
    :src="source"
    :style="{ width: `${size}px`, height: `${size}px` }"
    mode="aspectFit"
    aria-hidden="true"
  />
</template>
<script setup lang="ts">
// WeChat components share page primitives and forward root layout classes without a host box.
defineOptions({ options: { virtualHost: true, styleIsolation: 'shared' } })
import { computed } from 'vue'
const props = withDefaults(defineProps<{ name: string; color?: string; size?: number }>(), {
  color: '#A1A1AA',
  size: 24
})
const names = ['home', 'plan', 'action', 'mine', 'arrow', 'search', 'bolt']
const source = computed(() => {
  const color = props.color.toLowerCase()
  const tone =
    color === '#ccff00' ? 'accent' : ['#000', '#000000'].includes(color) ? 'ink' : 'muted'
  return `/static/icons/${names.includes(props.name) ? props.name : 'action'}-${tone}.png`
})
</script>
