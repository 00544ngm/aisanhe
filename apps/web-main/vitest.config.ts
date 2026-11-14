import { defineConfig } from 'vitest/config';
import path from 'node:path';

// 单测只跑纯逻辑（不挂载 React、不启浏览器），所以 environment 用 node。
// alias 必须和 tsconfig.json 的 paths（"@/*": ["./*"]）保持一致，
// 否则 lib/api-v1-server.ts 里的 `@/lib/api-v1` 在 vitest 下解析不到。
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(process.cwd()),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.test.ts'],
    exclude: ['node_modules/**', '.next/**', '.next-build/**'],
  },
});
