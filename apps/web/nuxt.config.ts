import tailwindcss from '@tailwindcss/vite';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  typescript: {
    strict: true,
  },
  runtimeConfig: {
    public: {
      // Overridden by NUXT_PUBLIC_API_BASE (see .env.example).
      apiBase: 'http://127.0.0.1:3000/api/v1',
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'Home Rental & Relocation',
      meta: [
        {
          name: 'description',
          content: 'Find your home. Secure your agreement. Move in. We handle the rest.',
        },
      ],
    },
  },
});
