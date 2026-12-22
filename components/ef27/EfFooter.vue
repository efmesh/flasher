<template>
  <footer class="ef-footer">
    <p>
      EF Mesh Flasher is free software under the
      <a :href="pub('LICENSE.txt')">GNU GPL v3.0</a>. It is a modified version of the
      <a :href="UPSTREAM_FLASHER_URL" rel="noopener">Meshtastic Web Flasher</a>.
      Source for this flasher: <a :href="EF_FLASHER_SOURCE_URL" rel="noopener">efmesh/flasher</a>.
      <template v-if="build">
        Source for the firmware you picked ({{ build.version }}):
        <a :href="build.source" rel="noopener" data-testid="firmware-source">{{ build.source.replace('https://', '') }}</a>.
      </template>
    </p>
    <p>
      <small>Meshtastic® is a registered trademark of Meshtastic LLC. EF Mesh is a community project and is not
        affiliated with or endorsed by the Meshtastic project.</small>
    </p>
  </footer>
</template>

<script setup lang="ts">
import { EF_FLASHER_SOURCE_URL, UPSTREAM_FLASHER_URL, pub } from '~/utils/ef27/config'
import type { Ef27Build } from '~/utils/ef27/manifest'

defineProps<{ build: Ef27Build | null }>()
</script>
