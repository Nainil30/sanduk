import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['dist', 'node_modules', '.tools', 'my-data', 'cli/*.mjs', 'eslint.config.js', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...ts.configs.strict,
  { rules: { 'no-undef': 'off', '@typescript-eslint/no-explicit-any': 'error', '@typescript-eslint/no-non-null-assertion': 'off', '@typescript-eslint/no-dynamic-delete': 'off' } },
  { files: ['src/ui/**/*.{ts,tsx}'], plugins: { 'react-hooks': hooks }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' } },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'fetch', 'window', 'document', 'localStorage', 'indexedDB', 'performance', 'navigator', 'crypto'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }, { object: 'Date', property: 'now' }],
      'no-restricted-syntax': ['error', { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Pass dates in; the engine has no clock.' }, { selector: "CallExpression[callee.property.name='localeCompare']", message: 'Locale-dependent sorting breaks determinism.' }],
      'no-restricted-imports': ['error', { patterns: ['react', 'react-*', 'dexie', '**/services/*', '**/ui/*'] }],
    },
  },
)
