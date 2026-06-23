import coreWebVitals from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'

const eslintConfig = [
  ...coreWebVitals,
  ...typescript,
  {
    ignores: ['.next/**', 'node_modules/**', 'next-env.d.ts'],
  },
  {
    // These React Compiler / experimental hook rules flag idiomatic patterns
    // this app relies on (e.g. the SSR `setMounted(true)` hydration guard and
    // loading fetched data into state on dependency change). Keep them as
    // warnings rather than hard errors so the build stays green on correct code.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
]

export default eslintConfig
