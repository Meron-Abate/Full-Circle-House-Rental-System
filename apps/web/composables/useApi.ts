/** Base URLs and error helpers shared by every page. */
export function useApi() {
  const config = useRuntimeConfig();
  const apiBase = String(config.public.apiBase).replace(/\/$/, '');
  // "http://host:3000/api/v1" → "http://host:3000"; media URLs from the API are absolute paths.
  const apiOrigin = apiBase.replace(/\/api\/v1$/, '');

  function mediaUrl(path: string): string {
    return path.startsWith('http') ? path : `${apiOrigin}${path}`;
  }

  /** Turns an API error into a sentence a person can read. */
  function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
    const data = (err as { data?: { message?: unknown; details?: { missing?: string[] } } })?.data;
    if (!data) return fallback;
    if (Array.isArray(data.message)) return data.message.join('. ');
    if (typeof data.message === 'string') {
      const missing = data.details?.missing;
      return missing?.length ? `${data.message}: ${missing.join(', ')}` : data.message;
    }
    return fallback;
  }

  return { apiBase, apiOrigin, mediaUrl, errorMessage };
}
