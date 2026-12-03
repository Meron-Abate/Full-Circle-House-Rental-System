// @ts-check
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import vue from 'eslint-plugin-vue';
import vueParser from 'vue-eslint-parser';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.output/**',
      '**/.nuxt/**',
      '**/coverage/**',
      'node_modules/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser: tseslint.parser, sourceType: 'module' },
      globals: globals.browser,
    },
  },
  {
    files: ['services/**/*.ts', 'apps/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.mjs', '**/*.js', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/web/**/*.{ts,vue}'],
    languageOptions: { globals: globals.browser },
    rules: {
      // Nuxt auto-imports (ref, computed, useRuntimeConfig, ...) are not declared to ESLint.
      'no-undef': 'off',
    },
  },
  {
    // Nuxt file-based routing: pages/index.vue is the home route and is a valid single-word name.
    files: ['apps/web/pages/**/*.vue', 'apps/web/layouts/**/*.vue'],
    rules: {
      // Route pages and layouts are named by URL, so single words such as 'faq' or 'about' are correct.
      'vue/multi-word-component-names': 'off',
    },
  },
  {
    // Config files and tests use the built-in test runner's globals where needed.
    files: ['**/*.spec.ts', '**/*.test.ts', 'services/api/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  prettier,
);
