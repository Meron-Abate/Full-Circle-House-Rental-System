<script setup lang="ts">
defineProps<{ eyebrow: string; title: string }>();
</script>

<template>
  <section class="hero-surface border-b border-stone-200/70">
    <div class="container-page py-14 sm:py-20">
      <p class="eyebrow">{{ eyebrow }}</p>
      <h1 class="mt-3 max-w-3xl text-4xl sm:text-5xl">{{ title }}</h1>
      <p v-if="$slots.default" class="mt-5 max-w-2xl text-lg leading-relaxed text-stone-600">
        <slot />
      </p>
    </div>
  </section>
</template>
