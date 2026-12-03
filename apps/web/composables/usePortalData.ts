/**
 * Loads data for a signed-in page. Starts only once the session is restored in the browser,
 * so the request carries the access token. Exposes loading, error and a reload function.
 *
 * The loader receives `authed`, the authenticated request function:
 *   usePortalData(async (authed) => authed<Thing>('/renters/me/things'))
 */
export function usePortalData<T>(loader: (authed: ReturnType<typeof useAuth>['authed']) => Promise<T>) {
  const { authed, errorMessage } = useAuth();
  const data = ref<T | null>(null) as Ref<T | null>;
  const loading = ref(true);
  const error = ref<string | null>(null);
  const started = ref(false);

  async function load(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      data.value = await loader(authed);
    } catch (err) {
      error.value = errorMessage(err, 'We could not load this page. Please try again.');
    } finally {
      loading.value = false;
    }
  }

  /** Call once the page knows the user is signed in. Later calls do nothing; use reload to refresh. */
  function start(): void {
    if (started.value) return;
    started.value = true;
    void load();
  }

  return { data, loading, error, reload: load, start };
}
