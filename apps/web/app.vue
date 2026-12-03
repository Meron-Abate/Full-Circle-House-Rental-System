<script setup lang="ts">
// Restore a signed-in session on load (browser only).
const { restore } = useAuth();
onMounted(() => restore());
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
