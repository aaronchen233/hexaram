<script setup lang="ts">
const props = defineProps<{ name: IconName }>()

type IconName =
  | 'swords'
  | 'sparkles'
  | 'layers'
  | 'zap'
  | 'route'
  | 'upload'
  | 'database'
  | 'clock'
  | 'refresh'
  | 'check'
  | 'alert'
  | 'close'
  | 'shield'

const PATHS: Record<IconName, string[]> = {
  swords: [
    'M14.5 17.5 3 6V3h3l11.5 11.5',
    'm13 19 6-6',
    'm16 16 4 4',
    'm19 21 2-2',
    'm14.5 17.5 2.5 2.5 2-2-2.5-2.5',
  ],
  sparkles: [
    'm12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3Z',
    'M19 17v4M17 19h4M5 3v4M3 5h4',
  ],
  layers: ['m12 2 9 5-9 5-9-5 9-5Z', 'm3 12 9 5 9-5', 'm3 17 9 5 9-5'],
  zap: ['M13 2 4 14h7l-1 8 9-12h-7l1-8Z'],
  route: ['M6 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M8.6 14.5 15.4 6.5'],
  upload: ['M12 16V4m0 0L8 8m4-4 4 4', 'M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3'],
  database: ['M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3Z', 'M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6', 'M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 7v5l3 2'],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 5v6h-6'],
  check: ['m5 12 4 4L19 6'],
  alert: ['M12 9v4m0 4h.01', 'M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'],
  close: ['M18 6 6 18M6 6l12 12'],
  shield: ['M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z', 'm9 12 2 2 4-4'],
}
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, i) in PATHS[props.name]" :key="i" :d="d" />
  </svg>
</template>
