import antfu from '@antfu/eslint-config'

export default antfu({
  vue: true,
  typescript: true,
  ignores: ['src/auto-imports.d.ts', '.superpowers/**', 'pnpm-lock.yaml'],
})
