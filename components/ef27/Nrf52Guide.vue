<template>
  <div class="ef-uf2">
    <ol class="ef-guide">
      <li data-testid="uf2-step-download">
        <h3>Get the file</h3>
        <p>We check its fingerprint in this browser before saving it.</p>
        <button
          type="button"
          class="ef-btn ef-btn-primary"
          :disabled="state === 'verifying'"
          data-testid="uf2-download"
          @click="download"
        >
          {{ state === 'verifying' ? 'Checking...' : `Download ${build.title}` }}
        </button>
        <p v-if="state === 'saved'" class="ef-ok" data-testid="integrity-ok">
          Fingerprint matches. Saved <code>{{ fileName }}</code> to your Downloads.
        </p>
        <IntegrityRefusal v-if="integrityError" :error="integrityError" action="saved" />
        <div v-else-if="errorText" class="ef-alert ef-alert-bad" role="alert" data-testid="flash-error">{{ errorText }}</div>
      </li>
      <li>
        <h3>Put the node in install mode</h3>
        <p>Plug the {{ device.name }} into your computer with a USB data cable. {{ device.uf2!.enterBootloader }}</p>
        <p class="ef-muted">It worked if the screen or light changes and the next step's drive appears. Nothing after 10 seconds? Unplug it and try again, a bit faster.</p>
      </li>
      <li>
        <h3>Find the drive</h3>
        <p data-testid="uf2-drive-name">
          A drive called <template v-for="(n, i) in driveNames" :key="n"><template v-if="i"> or </template><strong>{{ n }}</strong></template>
          appears on your computer, like a USB stick.
        </p>
        <p class="ef-muted">On a Mac it shows in the Finder sidebar under Locations. On Windows, open File Explorer and look under This PC.</p>
      </li>
      <li>
        <h3>Drag the file onto the drive</h3>
        <p>
          Drag <code>{{ fileName }}</code> onto that drive. The drive disappears and the
          node restarts by itself. A "disk not ejected properly" warning is normal.
        </p>
        <p class="ef-muted">The file is in your Downloads folder. Open Downloads in one window and the drive in another, then drag it across.</p>
      </li>
    </ol>
    <fieldset class="ef-reuse" data-testid="uf2-reuse">
      <legend>Has this node been used before?</legend>
      <p class="ef-muted">
        This kind of node keeps its old settings when you drag new firmware on. The EF settings only load on a
        brand-new node or after a factory reset, so old channels (and their position settings) stay as they were.
      </p>
      <label><input v-model="reuse" type="radio" value="new" data-testid="uf2-reuse-new"> New, never set up</label>
      <label><input v-model="reuse" type="radio" value="used" data-testid="uf2-reuse-used"> Used before (2026, or any other settings)</label>
      <p v-if="reuse === 'used'" class="ef-muted" data-testid="uf2-reuse-next">Next we'll send you to the setup page, which finds the old settings that need changing and fixes them (or you can factory reset the node).</p>
      <p v-else-if="reuse === 'new'" class="ef-muted">Next, the setup page names your radio, adds your squad and checks everything.</p>
    </fieldset>
    <button
      type="button"
      class="ef-btn"
      :disabled="state !== 'saved' || !reuse"
      data-testid="uf2-done"
      @click="$emit('done', reuse === 'used')"
    >
      Done, it restarted
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import IntegrityRefusal from './IntegrityRefusal.vue'
import type { EfDevice } from '~/utils/ef27/allowlist'
import { fetchVerifiedFile, type Ef27Build, type Ef27File } from '~/utils/ef27/manifest'
import { IntegrityError } from '~/utils/ef27/verify'

const props = defineProps<{ device: EfDevice, build: Ef27Build, file: Ef27File }>()
defineEmits<{ done: [usedBefore: boolean] }>()

const state = ref<'idle' | 'verifying' | 'saved' | 'refused' | 'error'>('idle')
const reuse = ref<'new' | 'used' | null>(null)
const errorText = ref('')
const integrityError = ref<IntegrityError | null>(null)
const fileName = computed(() => props.file.path.split('/').pop()!)
const driveNames = computed(() => props.device.uf2!.driveNames)

async function download() {
  integrityError.value = null
  errorText.value = ''
  state.value = 'verifying'
  try {
    if (props.file.role !== 'uf2') throw new Error(`Unexpected file ${props.file.path} for a drag-and-drop node`)
    const bytes = await fetchVerifiedFile(props.file)
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName.value
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    state.value = 'saved'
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
  }
}
</script>
