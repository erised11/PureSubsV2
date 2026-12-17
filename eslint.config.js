// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // backend/ is a separate Node project with its own lint/typecheck/test setup.
    ignores: ['dist/*', 'backend/**', 'terraform/**'],
  },
]);
