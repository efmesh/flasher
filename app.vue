<template>
  <div class="ef-app">
    <header class="ef-header">
      <img :src="pub('img/ef27/favicon.svg')" alt="" class="ef-logo" width="40" height="40">
      <div>
        <h1>EF Mesh Flasher</h1>
        <p class="ef-sub">Put EF Mesh firmware on your node for Electric Forest 2027. About 3 minutes, on a computer, at home before you go.</p>
      </div>
    </header>

    <div v-if="support !== 'ok'" class="ef-alert ef-alert-warn" role="note" data-testid="need-computer">
      <p v-if="support === 'phone'">
        <strong>Flashing needs a computer:</strong> Chrome or Edge on a Windows, Mac, Linux or ChromeOS computer, and a
        USB data cable. Phones can't install firmware. On a phone? Use the EF Mesh app to set up your node; the firmware
        update can wait until you're at a computer.
      </p>
      <p v-else>
        <strong>This browser can't install firmware.</strong> Open this page in Google Chrome or Microsoft Edge on a
        computer (both free) and have a USB data cable ready.
      </p>
    </div>

    <main class="ef-main">
      <section class="ef-step" data-testid="step-device">
        <h2><span class="ef-num">1</span> Which node do you have?</h2>
        <EfDevicePicker v-model="deviceTarget" :devices="EF_DEVICES" />
        <p class="ef-muted">
          Not listed? It isn't on the EF list for 2027. Update it with the official
          <a href="https://flasher.meshtastic.org" rel="noopener noreferrer">Meshtastic Web Flasher</a> first, then open the
          <a :href="EF_SETUP_URL">setup page</a> to add the EF settings.
        </p>
      </section>

      <section v-if="device" class="ef-step" data-testid="step-firmware">
        <h2><span class="ef-num">2</span> Firmware</h2>
        <p v-if="manifestState === 'loading'" class="ef-muted">Loading the EF firmware list...</p>
        <div v-else-if="manifestState === 'error'" class="ef-alert ef-alert-bad" role="alert" data-testid="manifest-error">
          {{ manifestError }}
        </div>
        <EfFirmwarePicker v-else-if="manifest" v-model="buildId" :builds="buildsForDevice" />
      </section>

      <section v-if="device && build && file" class="ef-step" data-testid="step-flash">
        <h2><span class="ef-num">3</span> Install</h2>
        <EfEsp32Flash
          v-if="device.arch === 'esp32'"
          :key="`${device.target}/${build.id}`"
          :device="device"
          :build="build"
          :files="files"
          @done="flashed = true"
        />
        <EfNrf52Guide
          v-else
          :key="`${device.target}/${build.id}`"
          :device="device"
          :build="build"
          :file="file"
          @done="(usedBefore: boolean) => { flashed = true; keptOldSettings = usedBefore }"
        />
      </section>

      <section v-if="flashed" class="ef-step ef-step-next" data-testid="step-next">
        <h2><span class="ef-num">4</span> Name your radio and set it up for Forest</h2>
        <p data-testid="next-text">
          Firmware is on. Next, give your radio a name and set it up for Forest: on the setup page
          (efmesh.com/setup), keep it plugged in and follow the steps, or open the EF Mesh app on your phone.
          It takes about a minute, and nothing about your squad is sent to us.
        </p>
        <div v-if="keptOldSettings" class="ef-alert ef-alert-bad" role="alert" data-testid="next-kept-settings">
          <strong>Required for a node you used before:</strong> your old channels and their position settings are still
          on it. A channel set to precise (the 2026 guide said so for forest-chat and Weather), or the sample squad
          <code>chgme-squad</code> with position on, can share your exact location with strangers. Before EF, open the
          setup page and fix every red item, or factory reset the node in the Meshtastic app so the EF settings load.
        </div>
        <a class="ef-btn ef-btn-primary ef-btn-big" :href="EF_SETUP_URL" data-testid="next-setup">Next: name your radio and set it up</a>
      </section>
    </main>

    <EfFooter :build="build" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { EF_DEVICES, efDeviceFromQuery } from '~/utils/ef27/allowlist'
import { EF_SETUP_URL, pub } from '~/utils/ef27/config'
import { flashSupport, type FlashSupport } from '~/utils/ef27/env'
import { loadManifest, orderedBuilds, type Ef27Manifest } from '~/utils/ef27/manifest'
import { IntegrityError } from '~/utils/ef27/verify'
import EfDevicePicker from '~/components/ef27/DevicePicker.vue'
import EfFirmwarePicker from '~/components/ef27/FirmwarePicker.vue'
import EfEsp32Flash from '~/components/ef27/Esp32Flash.vue'
import EfNrf52Guide from '~/components/ef27/Nrf52Guide.vue'
import EfFooter from '~/components/ef27/EfFooter.vue'

const deviceTarget = ref<string | null>(null)
// Assume a capable computer until mounted, so the generated HTML has no banner flash on desktops.
const support = ref<FlashSupport>('ok')
const buildId = ref<string | null>(null)
const flashed = ref(false)
// nRF52 UF2 keeps the node's settings (no erase), so a reused node needs the checker or a factory reset.
const keptOldSettings = ref(false)

const manifest = ref<Ef27Manifest | null>(null)
const manifestState = ref<'loading' | 'ready' | 'error'>('loading')
const manifestError = ref('')

const device = computed(() => EF_DEVICES.find(d => d.target === deviceTarget.value) ?? null)
const buildsForDevice = computed(() =>
  manifest.value && device.value
    ? orderedBuilds(manifest.value).filter(b => b.targets[device.value!.target]?.length)
    : [],
)
const build = computed(() => buildsForDevice.value.find(b => b.id === buildId.value) ?? null)
const files = computed(() => (build.value && device.value ? build.value.targets[device.value.target] ?? [] : []))
const file = computed(() => (device.value?.arch === 'esp32' ? files.value.find(f => f.role === 'factory') : files.value.find(f => f.role === 'uf2')) ?? null)

// Preselect the EF build whenever the device (and so the build list) changes.
watch(buildsForDevice, (builds) => {
  if (!builds.some(b => b.id === buildId.value)) buildId.value = builds.find(b => b.default)?.id ?? null
}, { immediate: true })
watch([deviceTarget, buildId], () => {
  flashed.value = false
  keptOldSettings.value = false
})

onMounted(async () => {
  support.value = flashSupport({ hasSerial: 'serial' in navigator, userAgent: navigator.userAgent })
  // A link from /setup (`?device=<env>`) preselects that node; ids outside the EF list are ignored.
  const linked = efDeviceFromQuery(window.location.search)
  if (linked && !deviceTarget.value) deviceTarget.value = linked.target
  try {
    manifest.value = await loadManifest()
    manifestState.value = 'ready'
  }
  catch (e) {
    manifestState.value = 'error'
    manifestError.value = e instanceof IntegrityError
      ? 'The EF firmware list failed its integrity check, so nothing is offered. Try again later.'
      : `Could not load the EF firmware list. ${(e as Error).message}`
  }
})
</script>
