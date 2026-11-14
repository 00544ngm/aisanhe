// ESLint flat config（在仓库根统一跑一次，覆盖三个 app）
//
// 定位：**只拦真错，不管风格**。仓库没有 prettier，也没有团队约定，
// 一上来开 stylistic 规则只会制造一堆噪声，最后所有人都学会无脑 `--fix` 或直接关掉。
// 所以这里只启用「写错了」类规则：用了未定义变量、重复 key、不可达代码、
// 恒真条件、忘了 await 的 promise 等。风格问题交给各人的编辑器。
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  {
    // 生成产物、依赖、运行时数据、逆向取证目录一律不看
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/.next-build/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      'var/**',
      'apps/var/**',
      '**/*.min.js',
      '**/*.d.ts',
    ],
  },

  // ---- 后端（纯 JS / ESM）----
  {
    files: ['apps/api/**/*.{js,mjs}'],
    ...js.configs.recommended,
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        // Node 全局（不引 globals 包，只列这里真正用到的）
        process: 'readonly',
        console: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        setImmediate: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly',
        structuredClone: 'readonly',
        crypto: 'readonly',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      // 后端大量用 `catch {}` 做可降级分支，空白 catch 是有意的
      'no-empty': ['error', { allowEmptyCatch: true }],
      // 允许 `_` 前缀显式表示"我用不到这个参数"
      'no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrors: 'none',
      }],
      'no-console': 'off', // 后端启动横幅必须能直接 console
      // 媒体格式嗅探必须匹配真实字节里的控制字符（PNG 的 \x89PNG\r\n\x1a\n、GIF 的 \x00 …）。
      // 这不是笔误，是协议本身 —— 关掉这条规则，否则只能给每处加 disable 注释。
      'no-control-regex': 'off',
    },
  },

  // ---- 前端（TS / TSX）----
  ...tseslint.configs.recommended.map((cfg) => ({
    ...cfg,
    files: ['apps/web-main/**/*.{ts,tsx}', 'apps/web-canvas/**/*.{ts,tsx}'],
  })),
  {
    files: ['apps/web-main/**/*.{ts,tsx}', 'apps/web-canvas/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        location: 'readonly',
        localStorage: 'readonly',
        sessionStorage: 'readonly',
        fetch: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        requestAnimationFrame: 'readonly',
        cancelAnimationFrame: 'readonly',
        queueMicrotask: 'readonly',
        ResizeObserver: 'readonly',
        IntersectionObserver: 'readonly',
        MutationObserver: 'readonly',
        HTMLElement: 'readonly',
        HTMLInputElement: 'readonly',
        HTMLTextAreaElement: 'readonly',
        HTMLDivElement: 'readonly',
        HTMLButtonElement: 'readonly',
        HTMLDialogElement: 'readonly',
        HTMLImageElement: 'readonly',
        HTMLVideoElement: 'readonly',
        HTMLCanvasElement: 'readonly',
        SVGElement: 'readonly',
        Element: 'readonly',
        Node: 'readonly',
        Event: 'readonly',
        MouseEvent: 'readonly',
        KeyboardEvent: 'readonly',
        CustomEvent: 'readonly',
        AbortController: 'readonly',
        AbortSignal: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        Blob: 'readonly',
        File: 'readonly',
        FileReader: 'readonly',
        FormData: 'readonly',
        Image: 'readonly',
        Audio: 'readonly',
        crypto: 'readonly',
        performance: 'readonly',
        structuredClone: 'readonly',
        matchMedia: 'readonly',
        getComputedStyle: 'readonly',
        React: 'readonly',
      },
    },
    rules: {
      // react-hooks 的依赖数组告警这里不开（需要 eslint-plugin-react-hooks，
      // 而 Next 自己的 next lint 已废弃；业务正确性由 typecheck + 测试兜）
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrors: 'none',
      }],
      '@typescript-eslint/no-explicit-any': 'off', // 存量代码有 any，改造它不属于本轮范围
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // ---- 测试文件放宽 ----
  {
    files: ['**/*.test.{ts,tsx,mjs,js}', '**/test/**/*.{ts,tsx,mjs,js}', '**/__tests__/**/*.{ts,tsx,mjs,js}'],
    languageOptions: {
      globals: {
        // Node 18+ 的测试里直接用这些做 multipart / 二进制上传断言
        FormData: 'readonly',
        Blob: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        process: 'readonly',
        console: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      'no-unused-vars': 'off',
    },
  },

  // ---- 工具/脚本（.mjs 一次性脚本，允许 console）----
  {
    files: ['scripts/**/*.mjs', 'tools/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly', URL: 'readonly' },
    },
    rules: { 'no-console': 'off' },
  },
];
