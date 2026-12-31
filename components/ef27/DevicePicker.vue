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
      <img v-if="d.image" :src="pub(`img/devices/${d.image}`)" :alt="''" width="96" height="96" decoding="async">
      <span v-if="EF_PICKS.includes(d.target)" class="ef-badge" data-testid="device-pick">Our pick</span>
      <span class="ef-device-name">{{ d.name }}</span>
      <span class="ef-device-arch">{{ d.arch === 'esp32' ? 'Installs from a computer' : 'Drag-and-drop from a computer' }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { EfDevice } from '~/utils/ef27/allowlist'
import { pub } from '~/utils/ef27/config'
import { EF_PICKS } from '~/utils/ef27/env'

defineProps<{ devices: EfDevice[], modelValue: string | null }>()
defineEmits<{ 'update:modelValue': [string] }>()
</script>
