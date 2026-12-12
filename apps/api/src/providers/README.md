# 上游厂商接入指南（`apps/api/src/providers/`）

每个厂商独立一个文件，彻底与 `pipeline.js` 的队列、计费、重试、清理逻辑解耦。

## 目录说明
- `index.js` — 厂商分发注册表（按 `providers.style` 路由）
- `model-map.js` — 站内模型 ID → 上游模型名映射表
- `catsapi.js` — 猫图 ArtArt (`style='catsapi'`)
- `toapis.js` — ToAPIs (`style='toapis'`)
- `volcengine.js` — 火山方舟 Seedream / Seedance (`style='volcengine'`)
- `lingjing.js` — 灵境 / Dragon 视频 (`style='lingjing'`)
- `openai.js` — 标准 OpenAI / NewAPI 兼容中转站 (`style='openai'`)
- `wangpai.js` — 王牌 v1 (`style='wangpai-v1'`)

## 接入一家新厂商只需 3 步
1. **如果新厂商走标准 OpenAI 协议**：无需新建适配器，直接配 `style='openai'`。
2. **如果新厂商有自有协议（如异步任务 / 专属图生图格式）**：
   - 复制 `toapis.js` 为 `providers/<新厂商>.js`，导出 `call<Vendor>(provider, gen, ctx)`；
   - 在 `providers/index.js` 的 `PROVIDER_ADAPTERS` 加一行映射；
   - 在 `providers/model-map.js` 追加该厂商的模型 ID 映射。
3. 在 `.env` 填入密钥变量，在 `providers` 表新增记录、`data/models.json` 注册模型即可生效。
