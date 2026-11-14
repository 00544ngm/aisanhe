# 计划符合性检查报告

> 检查角色：约束智能体（plan-guardian）｜检查方式：只读核查，未修改任何代码与配置
> 检查时点：**2026-10-27 23:14 (+08)** ← 仓库当时仍在被其他执行方改动，本报告是**该时点的快照**
> 快照依据：`git status` = 1 个提交 `a535b57 chore: 初始化仓库骨架`；工作区有 6 个未提交删除 + 3 个未提交修改 + 4 个未跟踪项

---

## 检查基准

| 项 | 值 |
|---|---|
| 基准文档 | `融合计划-v2.md` v2.2（定稿 2026-10-27） |
| 实际路径 | `D:\wangpai\docs\融合计划-v2.md`（24077 B / 552 行） |
| SHA256 | `4DA7655ED9791DF71B4346BDA0D6F555116B04744B7B5A73F11563B9385D704D` |
| 仓库内副本 | **不存在**（仓库根本没有 `docs/` 目录，§1 要求的 `docs/` 未建） |

**基准差异报告**：任务书称为「`image-project\docs\融合计划-v2.md`（v2.2，451 行），以仓库内副本为准」。实测仓库内无 `docs/` 目录、无该文件，全库 `git ls-files` 也搜不到「融合」字样。因此本次唯一可用基准是工作区副本 `D:\wangpai\docs\融合计划-v2.md`，实测 **552 行**（与任务书所述 451 行不符）。差异疑为文档版本不同（v2.2 定稿后增补）。本报告的每一条判定均引用该文件章节号，请以此文件为准复核。

---

## 逐项符合性

| # | 检查项 | 计划要求 | 实际状态 | 结论 |
|---|---|---|---|---|
| 1 | 仓库可见性 | §3 第0步 第1条：首次 push 前设为 PRIVATE | `gh repo view` → `isPrivate:true, visibility:"PRIVATE"` | ✅符合 |
| 2 | `.gitignore` 落地且先于 push | §3 第0步 第2条：`node_modules/ .next/ dist/ var/ *.db *.sqlite .env* !.env.example` | 8 类路径 `git check-ignore -v` 实测全部命中（另含 `.turbo/ out/ build/ logs/ *.db-wal *.sqlite3 *.pem *.key public/uploads public/media-cache *.log`）；已随首提交入库 | ✅符合 |
| 3 | 敏感信息扫描 | §3 第0步 第3条：`gh secret scanning` + `grep -riE '(sk-\|AKIA\|BEGIN PRIVATE KEY\|password=)'` | 实测命中仅 2 处，均为代码变量名（`apps/api/src/team.js:146`、`apps/web-main/components/pages/TeamAdminActions.tsx:76` 的 `const password = ...`），**无真实密钥/令牌**；工作区无任何 `.env` 文件 | ✅符合（但无扫描记录归档，见偏离 M-4） |
| 4 | 许可证核对 | §3 第0步 第4条：new-api / infinite-canvas 等 LICENSE 逐个确认；复制部分必须可商用许可；保留 NOTICE | 全库 `LICENSE*/NOTICE*/COPYING*` 搜索**零结果**；`apps/web-canvas` 源自 infinite-canvas，其 LICENSE 为 **MIT © 2026 basketikun**（MIT 要求「版权声明与许可声明须随所有副本保留」）；new-api 为 **AGPLv3 + 第7条附加条款**，仓库内无任何核对痕迹 | ❌偏离 |
| 5 | 三端源码复制到位 | §3 第5/6/7条：复制（非 mv）`wangpaiai-replica→apps/web-main`、`impl→apps/api`、`infinite-canvas/web→apps/web-canvas`（去 `.git`） | 三目录均在；`apps/api/src` 与 `impl/src` **14 个文件逐字节哈希全同**；`apps/web-canvas` 与源仅 `package.json` 1 处差异；`.git` 已去；`public/uploads`(52 文件含 48MB mp4)、`public/media-cache` 未被复制 | ✅符合 |
| 6 | `shared/{contracts,types}` | §1：`shared/contracts`（OpenAPI/JSON Schema）、`shared/types`（仅类型，无运行时） | 目录不存在 | ⬜未开始 |
| 7 | `shared/` 不含运行时 | §1 硬规定 | 目录尚未建立，**不存在违规塞入运行时代码** | ✅符合（无违规；随 #6 一并 ⬜） |
| 8 | `gateway/` | §1 目录树含 `gateway/`（new-api，P1 才配） | 目录不存在；但 `services.json` 已把它列为 `startOrder` 首位、`api.dependsOn:["gateway"]` | ⬜未开始（且已成启动阻塞，见偏离 M-5） |
| 9 | `scripts/{up,down,health,fetch-refs}.ps1` | §3 第12条 + §1 | 仅 `scripts/test-smoke.ps1`(23955 B，计划外文件)；`up.ps1`/`down.ps1`/`health.ps1`/`fetch-refs.ps1` **全部不存在**；根 `package.json` 已引用 `scripts/check-coupling.ps1`、`scripts/test-smoke.ps1` | ⬜未开始 |
| 10 | `docs/` | §1 目录树 | 不存在（本报告与 `docs/audit/` 是首次创建） | ⬜未开始 |
| 11 | `var/` | §1 + §9.5 落盘 `var/logs/{svc}/YYYY-MM-DD.log` | 不存在（`.gitignore` 已预留 `var/` 规则） | ⬜未开始 |
| 12 | 端口 3201 / 3202 | §3 第8条：`web-main` dev/start `-p 3000 → -p 3201` | `apps/web-main/package.json`：`next dev -p 3201` / `next start -p 3201` ✅；`apps/web-canvas/package.json`：`vite … --port 3202` ✅ | ✅符合 |
| 13 | 端口 3200 / 3300 且无 3000 残留 | §1 + §3 第8条精神 | `services.json` 四端口 3300/3200/3201/3202 正确；**但 `apps/api/src/server.js:26` 仍为 `const PORT = Number(process.env.PORT \|\| 3000)`**；`apps/api/README.md` 5 处、`apps/web-main/README.md:13,18` 仍写 3000 | ⚠️部分 |
| 14 | `next.config.mjs` 代理与端口 | §3 第10条：确认（就叫这个名字） | 文件存在且与源项目**完全一致**，`API_BACKEND` 默认已是 `http://127.0.0.1:3200`，`/api/:path*`、`/media-cache/*`、`/uploads/*` 均代理到 3200 | ✅符合 |
| 15 | `services.json` | §3 第11条：端口、启动命令、依赖序、域名映射预留 | 四服务端口/cwd/cmd/health/dependsOn、`startOrder`、`domainMap`(`/`→web-main、`/canvas`→web-canvas、`/api`→api、`/v1`→gateway) 齐备；**但 `"$schema": "./services.schema.json"` 指向的文件不存在**；`api.health` 指向 `/api/health`，该路由在 `apps/api/src/*.js` 中**无任何声明** | ⚠️部分 |
| 16 | 包管理器统一 pnpm | §3 第9条：`packageManager` 字段 + `pnpm-lock.yaml`，**删 `package-lock.json`**，验收 `pnpm -r exec true` | 根 `package.json` 有 `"packageManager": "pnpm@9.15.0"`、根 `pnpm-workspace.yaml`(packages: `apps/*`)；三 app 的 `package-lock.json`/`bun.lock`/嵌套 `pnpm-workspace.yaml` **已从工作区删除但仍是未提交的 `D` 状态**；**根 `pnpm-lock.yaml` 不存在**；`apps/web-canvas/package.json` 仍有 `"test": "bun test"` | ⚠️部分 |
| 17 | `.env.example` | §3 第13条：端口、DB_DRIVER、AUTH_SECRET、GATEWAY_URL、STORAGE_ROOT | 不存在 | ⬜未开始 |
| 18 | 日志最小集位置 | §3 第14条 + §9.11：`apps/api/src/lib/logger.js`，**不得在 `shared/`** | `apps/api/src/lib/` 不存在，全库无 `logger.js`；`apps/api/src/*.js` 无 `trace_id`/`x-request-id`/JSON-Lines 相关代码 | ⬜未开始（位置无违规，因未建；`shared/` 也不存在） |
| 19 | 前端错误上报 | §3 第14条：`apps/web-canvas/src/lib/report-error.ts`，不与后端共用 | 不存在 | ⬜未开始 |
| 20 | 耦合检查脚本 | §1.1 + §3 第15条：`scripts\check-coupling.ps1` 含 5 条 `$forbidden`（web-main↛web-canvas、web-main↛api/src、web-canvas↛api/src、api↛web-main、apps↛gateway），命中 exit 1，接入 health.ps1 末尾 | 文件不存在 → 5 条规则无从核对；根 `package.json` 已有 `"check": "pwsh -NoProfile -File scripts/check-coupling.ps1"`，**当前执行必然报错** | ⬜未开始 |
| 21 | 依赖方向单向 | §1：`web-* → api → gateway → provider` 禁止反向 | 三 app 间无任何跨 app 相对引用；`shared/`、`gateway/` 尚不存在，无从反向依赖 | ✅符合（暂无可违反项） |
| 22 | 首次提交内容 | §3 第16条 + §10：提交推 image-project | 已有 1 次 push（`pushedAt 2026-10-27T15:09:04Z`）；**但提交内含逆向取证材料、22 个 `.bak`、`tsconfig.tsbuildinfo`、3 个 `package-lock.json`、`bun.lock`** | ⚠️部分 |
| 23 | 原目录不动（复制而非 mv） | §0 D8 + §3 验收「原 `D:\wangpai\{wangpaiai-replica,impl,infinite-canvas}` 无任何改动」 | `impl`、`wangpaiai-replica` 无 `.git`、文件 mtime 停在 10/17–10/19（未被触动的迹象）；**但 `D:\wangpai\infinite-canvas` 的 git 工作区有 `M web/package-lock.json`，mtime 2026-10-27 21:42:11，diff +2065/−763（新增 `i18next`/`react-i18next` 等）** | ❌偏离 |
| 24 | 未提前做 P1–P5 | §2 + §4 + §5：P0 不做网关/队列改造/画布改造 | `apps/api/src` 与 `impl/src` **逐字节相同**（未动 `failAndRefund`、未加事务、未加 `ux_credit_logs_once`）；`schema.sqlite.sql` 无 `assets`、`workflows`、`upstream_task_id`、`upstream_channel` 任一表/列；无 `apps/api/src/services/gateway.js`、无 `providers/`；`apps/web-canvas` 源码与 infinite-canvas 源**完全一致**（未做 P3 的「删本地 key/baseURL 指 impl/改调 `/api/tasks`」三处改造） | ✅符合（无越界） |

**统计**：24 行判定 → ✅ **9** ｜ ⚠️ **4** ｜ ❌ **2** ｜ ⬜ **9**
（✅ #1,2,3,5,7,12,14,21,24 ｜ ⚠️ #13,15,16,22 ｜ ❌ #4,23 ｜ ⬜ #6,8,9,10,11,17,18,19,20）

→ 已启动 **15** 项中：完全符合 9 项、基本符合 4 项、真偏离 **2** 项；**未开始 9 项属 P0 正常未完，不计入偏离**。
→ 按「已启动项」口径符合率 = **13/15 ≈ 87%**；按「P0 全部 16 条任务」口径符合率 = **9/24 ≈ 38%**（P0 明显未收尾）。

---

## 偏离清单（按严重度）

| # | 偏离项 | 计划依据 | 实际 | 严重度 | 处置建议 |
|---|---|---|---|---|---|
| H-1 | **许可证未核对，且 MIT 强制条款未履行** | §3 第0步 第4条「LICENSE 逐个确认，只参考不复制或保留 NOTICE；复制部分必须可商用许可」；§3 第0步「顺序不能反：首次 push 前」 | `apps/web-canvas` 整目录复制自 infinite-canvas（MIT © 2026 basketikun），全库无 `LICENSE`/`NOTICE`。MIT 明文要求「上述版权声明与许可声明须包含在本软件的所有副本或实质性部分中」——**当前复制已构成许可违约，且已 push 到远端**（顺序倒置：先 push 后补核对）。另 new-api 为 **AGPLv3 + 第7条附加条款**，而 §0 D6 决定用它作唯一网关，一旦把其源码/镜像随仓库分发或改造对外提供网络服务，触发 AGPL 开源义务，尚无核对记录 | 高 | ①`apps/web-canvas/` 补 `LICENSE`（原文）+ 顶部加 `NOTICE`：「本目录源自 github 项目 infinite-canvas，MIT © 2026 basketikun，修改处见 CHANGELOG」；②`gateway/` 只以**独立进程/镜像**方式引入 new-api，不把其源码纳入本仓库（守 §10），并在 `docs/audit/license-audit.md` 留 AGPL 结论与使用边界；③补一份许可证核对表（项目 / LICENSE 类型 / 是否可商用 / 处理方式） |
| H-2 | **参考项目原目录被改动** | §0 D8「原目录不动，复制进仓库，不做 git mv」；§3 验收「原 `D:\wangpai\{wangpaiai-replica,impl,infinite-canvas}` 无任何改动」 | `D:\wangpai\infinite-canvas` 的 `git status` 显示 `M web/package-lock.json`，mtime **2026-10-27 21:42:11**（当日且早于 push），diff +2065/−763，新增 `i18next ^26.3.6`、`react-i18next ^17.0.11` 等条目 → 说明在 P0 期间有人在该原目录执行过 `npm install`（被复制到 `apps/web-canvas` 的 `package-lock.json` 因此也带着这份污染，现已被删除） | 高 | 在该目录 `git checkout -- web/package-lock.json` 复原（不动业务源码），并把它加入 P0 验收脚本的检查项：三个原目录 `git status` 必须为空（无 `.git` 的用 mtime 基线） |
| M-1 | **端口 3000 残留（代码层）** | §1「apps/api :3200」；§3 第8条端口对齐精神 | `apps/api/src/server.js:26` `const PORT = Number(process.env.PORT \|\| 3000)`。当前靠 `services.json` 注入 `PORT=3200` 掩盖，但直接 `node src/server.js` 会起在 3000，与 §1 单端口约定冲突（本机 3000 又是系统保留段，`apps/web-main/README.md:18` 已记录 `EACCES`） | 中 | 默认值改 `3200`；同步 `apps/api/README.md`（5 处）、`apps/web-main/README.md`（2 处）端口描述 |
| M-2 | **包管理器收尾未完成** | §3 第9条「`packageManager` + `pnpm-lock.yaml`，删 `package-lock.json`」+ 验收「`pnpm -r exec true` 跑通（无混用 npm 锁文件）」 | ①根 `pnpm-lock.yaml` **缺失** → 验收命令无法成立；②3 个 `package-lock.json` + `bun.lock` + 2 个嵌套 `pnpm-workspace.yaml` 的删除**只在工作区、未提交**（`git status` 为 ` D`）；③`apps/web-canvas/package.json` 仍 `"test": "bun test"`（锁文件删了脚本没改，`pnpm test` 会失败）；④三个 app 的 `package.json` 无 `packageManager` 字段（根锁版本可接受，但需在选择上记录） | 中 | `git add -A` 提交这批删除 → `corepack pnpm install` 生成根 `pnpm-lock.yaml` → `web-canvas` 的 `test` 改 `vite`/`vitest` 或显式标注「bun 不在 CI 链」→ 跑 `corepack pnpm -r exec true` 留存输出 |
| M-3 | **不该进仓库的文件已进首提交** | §10「参考项目源码进仓库」边界 + §3 第0步 仓库卫生精神 | 604 个 tracked 文件中含：`apps/web-main/docs/{recon,audit,differences,PROGRESS}.md` + `docs/screenshots/*.png`（8 张，其中 `orig-home-1440x900.png` 是**原站截图**，属逆向取证材料）；22 个 `.bak`/`.orig`（`CanvasEditor.tsx.bak/.bak2/.bak3/.bak-20261019-020136`、`.nocheck-bak/` 16 个、`layout.tsx.bak2`、`next.config.mjs.orig-backend-proxy.bak`）；`tsconfig.tsbuildinfo`（构建产物，`.gitignore` 未覆盖）。**未**发现 `chunks/raw/samples/official-recon` 等第三方/参考项目源码混入 ✅ | 中 | `git rm --cached` 上述备份与 `tsbuildinfo`，`.gitignore` 增 `*.tsbuildinfo`、`*.bak*`、`*.orig*`；取证材料集中移到仓库外 `D:\wangpai\docs`，仓库内 `docs/` 只放计划与验收记录 |
| M-4 | **敏感扫描无记录、计划未入仓** | §3 第0步 第3条（扫描）+ §1（`docs/`） | 扫描本身零命中（✅），但无任何归档文件；`docs/` 目录不存在 → 融合计划本身也未进仓库，团队无单一份权威基准（本次已实测到「仓库副本不存在」这一后果） | 中 | 建 `docs/`，把 `融合计划-v2.md`(v2.2, SHA256 见上) 入库；`docs/audit/sensitive-scan.md` 记录命令、时间、命中与结论 |
| M-5 | **`services.json` 声明了不存在的依赖与健康端点** | §3 第11条（端口/启动命令/依赖序/域映射）+ §3 第12条（health.ps1 三行状态） | ①`"$schema": "./services.schema.json"` 指向的文件不存在；②`api.health = http://127.0.0.1:3200/api/health`，但 `apps/api/src/*.js` 中**无 `/api/health` 路由**（`scripts/test-smoke.ps1` 的注释也已指出这一点）；③`startOrder` 首位 `gateway` 的 `cwd: gateway` 目录不存在、`api.dependsOn:["gateway"]` → 按 `services.json` 写 `up.ps1` 将在第一步失败 | 中 | ①补 `services.schema.json`；②给 `apps/api` 加最小 `/api/health`（属 P0 可做的骨架性接口），或把 health 指向真实存在的端点；③`gateway` 在 P0 阶段标 `optional:true` / 从 `startOrder` 摘出，P1 再接回 |
| L-1 | 计划外脚本 | §3 第12条（只列 up/down/health）、§1（列 fetch-refs） | `scripts/test-smoke.ps1`(23955 B) 不在计划任何清单内，内容是功能性冒烟测试（逐条用 `Select-String` 在 api 源码中校验路由存在性） | 低 | 不冲突，登记进计划 §3 第12条附录或 `docs/audit/`；顺带把根 `package.json` 的 `smoke` 指向它说明用途 |
| L-2 | 根 `package.json` 脚本指向未建文件 | §3 第12/15条 | `"check": "… scripts/check-coupling.ps1"`（文件不存在）、`"smoke": "… scripts/test-smoke.ps1"`（存在）；`dev:api` 用 `pnpm --filter @wangpai/api start`（name 已对齐 ✅） | 低 | 随 #20 交付 `check-coupling.ps1` 后自然修复 |

---

## 提前/越界行为

**结论：没有发现 P1–P5 的提前实施。** 证据（逐项实测，非目测）：

1. **§5 的退款幂等改造（P2 缺口⓿）未动**：`apps/api/src/pipeline.js` 与 `impl/src/pipeline.js` SHA256 完全一致；全库无 `ux_credit_logs_once`、无 `BEGIN IMMEDIATE`、无 `AND credits >=` 条件退款语句。
2. **§5 的 ⓪①② 新表/新列未建**：`apps/api/schema.sqlite.sql` 的 40 张表中无 `assets`、无 `workflows`、无 `upstream_task_id`/`upstream_channel`（`grep` 零命中），与 §5「P2 才建」一致。
3. **§4 的网关层未起**：无 `apps/api/src/services/gateway.js`、无 `apps/api/src/providers/{newapi,comfyui}/`、无 `gateway/` 目录、`providers` 表仍是 impl 原有版本（未被改成 `credential_ref` 模型）。
4. **§6 的画布三处改造未做**：`apps/web-canvas` 与 `infinite-canvas/web` 仅 `package.json` 一处差异（改名 + 端口 3202），`baseURL`/`/api/tasks`/本地 key 三处均保持原状。
5. **§3 第14条明确「§9.8/9.9/9.10 挪到 P2」**：确实一个都没建。

**唯一的“越界”性质问题是顺序而非范围**：§3 第0步第4条（许可证核对）要求「首次 push 前、顺序不能反」，实际已在 push（`pushedAt 2026-10-27T15:09:04Z`）之后仍未做；同理第0步第3条（敏感扫描）无归档。属流程顺序偏离，见 H-1 / M-4。

**另一处需注意但不判偏离**：`apps/web-main` 依赖里仍有 `@xyflow/react@12`（React Flow）。计划 §10 把「React Flow 画布」列为不做项，但 §0 D1 的替换动作属 P3，`web-main` 现有画布页仍引用它——P0 阶段保持原样是**正确**的，不构成偏离；P3 落地时必须一并移除，此处仅登记为 P3 遗留。

---

## 结论

**P0 目前只做到约一半**（16 条任务里可判定的 24 个检查点：完全符合 9、基本符合 4、真偏离 2、未开始 9）。真正可交付的是「PRIVATE 仓库 / `.gitignore` 已落地并先于 push / 三端源码复制逐字节保真 / 端口 3201·3202 / `next.config.mjs` 指向 3200 / 敏感信息零命中 / 无 P1–P5 提前实施」；`shared/`、`gateway/`、`scripts/{up,down,health,fetch-refs}`、`docs/`、`var/`、`.env.example`、`logger.js`、`report-error.ts`、`check-coupling.ps1` 共 9 个检查点**尚未开始**——属 P0 未完成的正常状态，**不算偏离**，但按 §2「硬验收不过不进下一阶段」，P1 不得启动。

**真正的偏离只有 2 项（均为高危）**：①许可证核对缺失且 MIT 的版权声明保留义务未履行，同时 AGPLv3 的 new-api 使用边界没有任何结论——且违反了「首次 push 前完成」的顺序约束；②参考项目原目录 `infinite-canvas` 被写入（`web/package-lock.json` 被 npm 改动）。中危 5 项集中在「包管理器收尾未提交/根锁缺失」「3000 端口残留」「`services.json` 声明了不存在的 schema 与 health 端点、且把不存在的 gateway 设为前置依赖」「取证材料与 `.bak` 已进首提交」「计划本身没进仓库」。

**最该立刻纠正的 3 项**：
1. 补 `apps/web-canvas` 的 LICENSE/NOTICE（MIT 强制），并出一份含 new-api AGPLv3 结论的许可证核对表 → 卸掉 H-1 的合规炸弹；
2. 复原 `D:\wangpai\infinite-canvas\web\package-lock.json`，并把「三个原目录零改动」写进 P0 验收自动化 → 关闭 H-2；
3. 一次性收口包管理器（提交那 6 个删除 + 生成根 `pnpm-lock.yaml` + 改掉 `bun test`）并跑通 `corepack pnpm -r exec true`，同时把 `apps/api/server.js` 的 3000 默认值改成 3200 → 让 §3 验收里唯一可自动化的那两条真正可跑。

> 复核提示：本报告是 2026-10-27 23:14 的快照，检查期间观察到 `scripts/`、根 `package.json`、根 `pnpm-workspace.yaml` 在三分钟内由无到有——执行方仍在推进 P0。建议在 P0 收尾时重跑本清单（`git status` 应干净、`corepack pnpm -r exec true` 通过、`pwsh scripts/health.ps1` 三行状态），再据实更新本表。
