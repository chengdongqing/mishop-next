<!--VITE PLUS START-->

# 使用 Vite+ 统一 Web 工具链

本项目使用 Vite+，由 Vite、Rolldown、Vitest、tsdown、Oxlint、Oxfmt 和 Vite Task 组成。Vite+ 通过统一的全局 CLI `vp` 提供运行时管理、包管理和前端工具。Vite+ 与 Vite 不同，通过 `vp dev` 和 `vp build` 调用 Vite。使用 `vp help` 查看命令列表，使用 `vp <command> --help` 查看特定命令说明。

文档位于本地 `node_modules/vite-plus/docs` 或 https://viteplus.dev/guide/。

## 内置命令与项目脚本

`vp <name>` 执行内置命令；`vp run <name>` 执行 `package.json` 脚本或 `vite.config.ts` 任务。项目脚本不能覆盖内置命令，因此 `vp dev` 与 `vp run dev` 可能执行不同操作。先检查 `package.json` 和 `vite.config.ts`，若项目定义同名脚本或任务，使用 `vp run <name>`。

## 导入约定

在 `vite.config.ts` 中从 `vite-plus` 导入 `defineConfig`。测试 API（`describe`、`it`/`test`、`expect`、`vi` 及 hooks）从 `vite-plus/test` 导入，而非 `vitest` 或 `@jest/globals`。只安装 `vite-plus` 即可；即便 `package.json` 中没有 `vitest`，`vp test` 也会解析内置的 Vitest 5，因此运行 `tsc` 和 `vp lint` 检测可能被 npm 依赖提升掩盖的 `vitest` 导入。

- 测试配置放在 `vite.config.ts` 的 `test` 块中，移除 `vitest.config.*`。Vitest 优先加载 `vitest.config.*`，因此存在该文件时会忽略 `vite.config.ts` 中的 `test` 设置。
- 自定义匹配器（`expect.extend`）：在含 `import 'vite-plus/test'` 的 `declare module 'vite-plus/test'` 中，直接在 `interface Matchers<R extends void | Promise<void> = void | Promise<void>, T = unknown>` 声明方法。如果保留 `declare module 'vitest'`，必须直接依赖与 Vite+ 内置版本完全一致的 `vitest`。同步匹配器返回 `R`，异步匹配器返回 `Promise<void>`。避免使用返回接收类型、`unknown` 或 `any` 的旧式 `Assertion<T>` 声明。泛型默认值必须一致，否则 `tsc` 报 `TS2428`。
- 在 `test.setupFiles` 对应的文件或每个使用匹配器的测试文件中，使用 `import '@testing-library/jest-dom/vitest'` 注册 jest-dom 匹配器。根入口针对 Jest。类型检查时将 TypeScript setup 文件纳入 `tsconfig.json` 或将 `@testing-library/jest-dom/vitest` 加入 `compilerOptions.types`；`types` 仅加载类型声明。使用 jest-dom `<8` 或 `node_modules` 中的 `.d.ts` 出现 `TS2428`/`TS2320` 时，设置 `skipLibCheck: true`，并在 `.ts` 文件中用 `@ts-expect-error` 探针核对匹配器类型。不直接依赖 `vitest` 时，通过 `tsconfig.json` 的 `types` 使用 `"vite-plus/test/globals"`，而非 `"vitest/globals"`。
- 如需从 Jest 转换，遵循 `node_modules/vite-plus/docs/guide/migrate-jest.md`：`vp migrate` 不转换 Jest 测试或配置。将 `jest.config.*` 移入 `vite.config.ts` 的 `test` 块（合并 `setupFiles` 与 `setupFilesAfterEnv` 至 `test.setupFiles`），将 `jest.*` 转为从 `vite-plus/test` 导入的 `vi`，重写 `moduleNameMapper` 别名/扩展名正则（使用 `^.*` 锚定及绝对路径），从 `tsconfig` 的 `types` 删除 `'jest'`，卸载 `jest`、`ts-jest`/`babel-jest`、`@types/jest` 与 `jest-environment-*`。

## 执行脚本

使用 `vpx <file>` 运行 TypeScript 和 JavaScript 文件。它支持枚举、装饰器、JSX 和 tsconfig `paths`，因此不要为运行脚本另加 `tsx` 或 `ts-node`。`vpx --watch <file>` 在依赖文件改变时重新执行文件，替代 `tsx watch`。`vp node <file>` 运行普通 Node.js 文件。

## 工具版本

运行 `vp toolchain` 查看活跃 Vite+ 版本中的工具版本和依赖关系；附加工具名可选择部分关系图，例如 `vp toolchain vite`。使用 `--global` 忽略本地 `vite-plus` 包。使用 `vp why <package>` 查看包管理器依赖图。

## 审查清单

- [ ] 拉取远端变更后、开始工作前运行 `vp install`。
- [ ] 运行 `vp check` 和 `vp test`，执行格式化、Lint、类型检查与测试。
- [ ] 检查 `vite.config.ts` 中的任务及 `package.json` 中验证所需脚本，通过 `vp run <script>` 执行。
- [ ] 环境设置、运行时或包管理器行为异常时，运行 `vp env doctor`，求助时附上输出。

<!--VITE PLUS END-->

## 商城开发约定

- 应用源码位于 `src/`，`@/` 和 `@pod/` 分别定位应用根及定制模块。`public/`、`migrations/`、`scripts/`、`tests/`、`docs/` 及配置保留仓库根目录。
- 修改前先读 [架构与业务边界](./docs/architecture.md)。调整订单状态或库存规则时同步更新文档与测试。
- 跨模块重构遵循[商城架构与工程约定](./docs/architecture.md)，依赖方向和循环由 `vp test tests/architecture.test.ts` 验证。
- 将可独立计算的规则放入对应业务模块。页面、Server Action 与 Worker 复用规则，避免复制 SQL。
- Server Action 从会话获取用户身份。支付回调处理函数仅由服务端路由调用。
- 使用 Decimal 计算金额，跨边界传递十进制字符串。
- 运行 `vp check`、`vp test`。订单持久化改动还需使用独立测试库运行集成测试。修改路由后运行 `vp run build`。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
