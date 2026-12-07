import defineReactAppConfig from '@taylorvance/tv-shared-dev/eslint/react-app';

export default [
  { ignores: ['public/engine/**'] },
  ...defineReactAppConfig(),
  {
    files: ['scripts/smoke.mjs', 'scripts/check-fairy.mjs'],
    languageOptions: {
      globals: {
        document: 'readonly',
        window: 'readonly',
        navigator: 'readonly',
      },
    },
  },
];
