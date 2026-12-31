<template>
  <div class="ef-flash">
    <div class="ef-alert ef-alert-warn" role="note" data-testid="erase-warning">
      <p><strong>Before you install: this erases the node completely.</strong></p>
      <ul>
        <li><strong>Your squad is wiped</strong>, along with every other channel and the node's name. You re-join the squad afterwards (step 4 does it).</li>
        <li><strong>The node gets a new security identity.</strong> Friends' private messages to it fail until their app hears the new one, usually within a few minutes on the mesh.</li>
        <li>Brand-new node? Nothing to lose, go ahead. Used it before? Note your squad's name, or keep a friend's squad QR handy to re-join.</li>
      </ul>
    </div>
    <ol class="ef-list">
      <li>Plug the {{ device.name }} into this computer with a USB data cable.</li>
      <li>Press <strong>Check and install</strong>, then pick the node in the pop-up (often "USB JTAG" or "CP210x").</li>
      <li>
        This erases the node (squad, channels, name and security identity) and installs {{ build.title }} ({{ build.version }}).
        If it won't connect, hold the <strong>BOOT</strong> button while plugging it in, then try again.
      </li>
    </ol>

    <button
      type="button"
      class="ef-btn ef-btn-primary"
      :disabled="busy || state === 'done'"
      data-testid="esp32-install"
      @click="install"
    >
      {{ state === 'verifying' ? 'Checking firmware...' : state === 'flashing' ? 'Installing...' : 'Check and install' }}
    </button>

    <p v-if="state === 'verified' || state === 'flashing'" class="ef-ok" data-testid="integrity-ok">
      Fingerprint matches the EF list.
    </p>
    <div v-if="state === 'flashing'" class="ef-progress" role="progressbar" :aria-valuenow="percent">
      <div :style="{ width: `${percent}%` }" />
    </div>

    <IntegrityRefusal v-if="integrityError" :error="integrityError" action="written to your node" />
    <div v-else-if="state === 'noport'" class="ef-alert" role="status" data-testid="no-port">
      No node was chosen. Plug it in and press <strong>Check and install</strong> again.
    </div>
    <div v-else-if="state === 'error'" class="ef-alert ef-alert-bad" role="alert" data-testid="flash-error">
      {{ errorText }}
    </div>
    <p v-if="state === 'done'" class="ef-ok" data-testid="flash-done">Done. Your node is restarting with {{ build.title }}.</p>

    <details v-if="log.length" class="ef-log">
      <summary>Details</summary>
      <pre>{{ log.join('\n') }}</pre>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import IntegrityRefusal from './IntegrityRefusal.vue'
import type { EfDevice } from '~/utils/ef27/allowlist'
import { ESP32_WRITE_ROLES, fetchVerifiedFile, type Ef27Build, type Ef27File } from '~/utils/ef27/manifest'
import { IntegrityError } from '~/utils/ef27/verify'

const props = defineProps<{ device: EfDevice, build: Ef27Build, files: Ef27File[] }>()
const emit = defineEmits<{ done: [] }>()

type State = 'idle' | 'verifying' | 'verified' | 'flashing' | 'done' | 'noport' | 'refused' | 'error'
const state = ref<State>('idle')
const percent = ref(0)
const log = ref<string[]>([])
const errorText = ref('')
const integrityError = ref<IntegrityError | null>(null)
const busy = computed(() => state.value === 'verifying' || state.value === 'flashing')

async function install() {
  integrityError.value = null
  errorText.value = ''
  state.value = 'verifying'
  // 1. Download and verify EVERY file before the browser is asked for a serial port.
  const images = []
  try {
    const toWrite = props.files.filter(f => ESP32_WRITE_ROLES.includes(f.role))
    if (toWrite.filter(f => f.role === 'factory').length !== 1) throw new Error('This build has no factory image for an ESP32 node')
    for (const f of toWrite) {
      if (f.offset === undefined) throw new Error(`Unexpected file ${f.path} for an ESP32 node`)
      const data = await fetchVerifiedFile(f)
      images.push({ data, offset: f.offset, label: f.path.split('/').pop()! })
    }
  }
  catch (e) {
    if (e instanceof IntegrityError) {
      integrityError.value = e
      state.value = 'refused'
    }
    else {
      errorText.value = (e as Error).message
      state.value = 'error'
    }
    return
  }
  state.value = 'verified'

  // 2. Only now touch Web Serial (esptool-js is loaded on demand).
  const { chooseSerialPort, flashEsp32, NoPortChosenError } = await import('~/utils/ef27/flashEsp32')
  let port: SerialPort
  try {
    port = await chooseSerialPort()
  }
  catch (e) {
    state.value = e instanceof NoPortChosenError ? 'noport' : 'error'
    errorText.value = (e as Error).message
    return
  }
  state.value = 'flashing'
  try {
    await flashEsp32(port, images, {
      log: line => log.value.push(line),
      progress: (p) => { percent.value = p },
    })
    state.value = 'done'
    emit('done')
  }
  catch (e) {
    errorText.value = `Install failed: ${(e as Error).message}. Unplug the node, plug it back in and try again.`
    state.value = 'error'
  }
}
</script>
