// Configuração do ESLint para todo o monorepo (formato "flat config").
// A formatação fica com o Prettier: eslint-config-prettier desliga as regras de estilo
// que brigariam com ele. Aqui ficam só as regras que pegam erro de verdade.
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/', '**/dist/', '**/coverage/', 'apps/api/uploads/'],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    rules: {
      // Convenção do projeto: o prefixo _ marca o que não é usado de propósito
      // (ex.: o _next obrigatório do tratador de erros do Express)
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },

  // API, scripts e seeds rodam no Node
  {
    files: ['apps/api/**/*.ts', 'packages/shared/**/*.ts', '**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },

  // Interface roda no navegador e usa hooks do React
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },

  prettier,
);
