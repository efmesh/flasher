<template>
  <div class="ef-builds" role="radiogroup" aria-label="Firmware">
    <label
      v-for="b in builds"
      :key="b.id"
      class="ef-build"
      :class="{ 'is-selected': modelValue === b.id }"
      data-testid="build-option"
      :data-build="b.id"
    >
      <input
        type="radio"
        name="ef-build"
        :value="b.id"
        :checked="modelValue === b.id"
        @change="$emit('update:modelValue', b.id)"
      >
      <span>
        <strong>{{ b.title }}</strong>
        <span v-if="b.default" class="ef-badge">Recommended</span>
        <span class="ef-version">{{ b.version }}</span>
        <span class="ef-build-summary">{{ b.summary }}</span>
      </span>
    </label>
    <p class="ef-muted">
      Both versions are frozen for EF 2027 and checked against their published fingerprints (sha256) before anything
      is written.
    </p>
  </div>
</template>

<script setup lang="ts">
import type { Ef27Build } from '~/utils/ef27/manifest'

defineProps<{ builds: Ef27Build[], modelValue: string | null }>()
defineEmits<{ 'update:modelValue': [string] }>()
</script>
