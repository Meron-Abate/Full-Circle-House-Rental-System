/**
 * For pages that need a signed-in user. Waits for the session to restore in the browser,
 * then sends visitors who are not signed in to the sign-in page, with a way back.
 */
export function useRequireSignIn() {
  const { isSignedIn, restore } = useAuth();
  const ready = ref(false);

  onMounted(async () => {
    await restore();
    if (!isSignedIn.value) {
      const route = useRoute();
      await navigateTo({ path: '/login', query: { redirect: route.fullPath } });
      return;
    }
    ready.value = true;
  });

  return { ready };
}
