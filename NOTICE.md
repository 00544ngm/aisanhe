# NOTICE — 第三方组件与许可声明

本仓库（`wangpai-image-project`）是私有项目。仓库内包含或依赖以下第三方作品，
各自的许可与归属如下。**任何再分发都必须保留本文件及相关许可文本。**

---

## 1. 源码级复用（本仓库含其代码）

### infinite-canvas → `apps/web-canvas/`

- **来源**：https://github.com/basketikun/infinite-canvas （`web/` 子目录）
- **许可**：MIT License
- **版权**：Copyright (c) 2026 basketikun
- **许可全文**：见 [`apps/web-canvas/LICENSE`](apps/web-canvas/LICENSE)
- **改动**：仅修改 `package.json` 中的端口（3000 → 3202）与包名；其余源码未改
- **义务**：MIT 要求「上述版权声明和许可声明应包含在软件的所有副本或主要部分中」——
  已通过保留 `apps/web-canvas/LICENSE` 履行

---

## 2. 独立进程依赖（本仓库**不含**其代码）

### new-api → `gateway/` 运行时

- **来源**：https://github.com/QuantumNous/new-api
- **许可**：**GNU AGPLv3**（含第 7 条附加条款）
- **使用方式**：作为**独立进程**运行，通过 HTTP (`http://127.0.0.1:3300`) 调用；
  **不复制其源码进本仓库**，不作为库 import，不修改其代码
- **AGPL 义务评估**：
  - 未修改 → 无需公开修改版源码
  - 未向第三方提供其界面/服务 → 不触发网络服务条款
  - 如需分发 `gateway/` 二进制，须同时提供对应源码（指向上游仓库）
- **状态**：P0 阶段未启用（`services.json` 中 `gateway.enabled = false`），P1 接入

### litellm / Toonflow / tigerowo

- 仅作为**架构参考**阅读，**未复制任何代码或资源**进本仓库

---

## 3. npm 依赖

`apps/*/package.json` 中声明的所有 npm 包，其许可见各自包的 `LICENSE`。
主要依赖及许可类型：

| 包 | 许可 |
|---|---|
| next / react / react-dom | MIT |
| express / cookie-parser / jsonwebtoken | MIT |
| @xyflow/react | MIT |
| antd / @ant-design/* | MIT |
| vite | MIT |
| pg | MIT |

> 完整清单用 `corepack pnpm licenses list` 生成。
> 本仓库为私有项目，不对外分发，故不逐一附全文；**若转为公开发布，须补全**。

---

## 4. 本仓库自有代码

`apps/api/`、`apps/web-main/`、`apps/web-canvas/`、`scripts/`、`docs/` 为本项目原创，
**All rights reserved**（私有，未选择开源许可）。

---

## 5. 合规检查点（交付前必须确认）

- [x] `apps/web-canvas/LICENSE` 保留 MIT 原文与 basketikun 版权
- [x] new-api 仅作独立进程，未复制源码
- [x] 参考项目（litellm / Toonflow / tigerowo）零代码复制
- [ ] 若公开发布：补全 npm 依赖许可清单
- [ ] 若分发 `gateway/` 二进制：随附 AGPLv3 源码获取方式

---

_最后更新：P0 阶段（许可证核对）_
