<template>
  <div class="ef-devices" role="radiogroup" aria-label="Your node">
    <button
      v-for="d in devices"
      :key="d.target"
      type="button"
      role="radio"
      class="ef-device"
      :class="{ 'is-selected': modelValue === d.target }"
      :aria-checked="modelValue === d.target"
      :data-target="d.target"
      data-testid="device-option"
      @click="$emit('update:modelValue', d.target)"
    >
      <img v-if="d.image" :src="pub(`img/devices/${d.image}`)" :alt="''" loading="lazy">
      <span class="ef-device-name">{{ d.name }}</span>
      <span class="ef-device-arch">{{ d.arch === 'esp32' ? 'Installs in this browser' : 'Drag-and-drop install' }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { EfDevice } from '~/utils/ef27/allowlist'
import { pub } from '~/utils/ef27/config'

defineProps<{ devices: EfDevice[], modelValue: string | null }>()
defineEmits<{ 'update:modelValue': [string] }>()
</script>
