<script setup lang="ts">
defineProps<{ brand?: boolean }>()
</script>

<template>
  <i class="pulse" aria-hidden="true">
    <b v-for="(size, i) in brand ? [7, 14, 21, 12, 24, 17, 8] : [8, 14, 20, 12, 7]" :key="i" :style="{ '--i': i, '--sz': `${size}px` }" />
  </i>
</template>
