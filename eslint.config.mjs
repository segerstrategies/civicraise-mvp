import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // Existing MVP code uses explicit any and effects that need gradual cleanup.
  { files: ['**/*.{js,jsx,ts,tsx}'], rules: { '@typescript-eslint/no-explicit-any': 'warn', 'react-hooks/set-state-in-effect': 'warn', 'react-hooks/purity': 'warn' } },
  globalIgnores(['.next/**', 'node_modules/**', 'next-env.d.ts']),
]);
