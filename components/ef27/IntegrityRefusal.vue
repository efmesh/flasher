<template>
  <div class="ef-alert ef-alert-bad" role="alert" data-testid="integrity-refusal">
    <strong>Stopped. This file failed its fingerprint check, so it was not {{ action }}.</strong>
    <p>{{ error.message }}</p>
    <p v-if="error.actual" class="ef-hash">
      expected {{ error.expected.slice(0, 16) }}... got {{ error.actual.slice(0, 16) }}...
    </p>
    <p>Nothing was written to your node. Reload the page and try again; if it keeps happening, tell us at the EF Mesh booth.</p>
  </div>
</template>

<script setup lang="ts">
import type { IntegrityError } from '~/utils/ef27/verify'

defineProps<{ error: IntegrityError, action: string }>()
</script>
