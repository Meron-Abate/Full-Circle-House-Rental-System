export type DependencyStatus = 'up' | 'down';

export interface ApiHealth {
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  dependencies: { database: DependencyStatus; redis: DependencyStatus };
  postgisVersion?: string;
}

/**
 * Reads the API health endpoint. A 503 from the API still carries the report
 * body, so the degraded state is shown instead of a generic failure.
 */
export function useApiHealth() {
  const config = useRuntimeConfig();

  const health = ref<ApiHealth | null>(null);
  const error = ref<string | null>(null);
  const loading = ref(true);

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      health.value = await $fetch<ApiHealth>(`${config.public.apiBase}/health`);
    } catch (err) {
      const data = (err as { data?: ApiHealth }).data;
      if (data && 'dependencies' in data) {
        health.value = data;
      } else {
        health.value = null;
        error.value = 'The API is not reachable. Check that it is running and CORS is configured.';
      }
    } finally {
      loading.value = false;
    }
  }

  onMounted(load);
  return { health, error, loading, reload: load };
}
