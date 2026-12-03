<script setup lang="ts">
import { APPLICATION_STATUS_LABEL, DOCUMENT_STATUS_LABEL } from '~/composables/useFormat';

const props = defineProps<{ status: string; kind?: 'application' | 'document' }>();

const entry = computed(() => {
  const table = props.kind === 'document' ? DOCUMENT_STATUS_LABEL : APPLICATION_STATUS_LABEL;
  return table[props.status] ?? { label: props.status, tone: 'open' as const };
});

const classes = computed(() => {
  switch (entry.value.tone) {
    case 'good':
      return 'bg-brand-100 text-brand-800';
    case 'action':
      return 'bg-terra-500/15 text-terra-600';
    case 'closed':
      return 'bg-stone-200 text-stone-700';
    default:
      return 'bg-sky-100 text-sky-800';
  }
});
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-semibold"
    :class="classes"
  >
    {{ entry.label }}
  </span>
</template>
