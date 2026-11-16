# 上游密钥轮换清单

> 记录时间：2026-11-16
> 触发原因：`config/wangpai-providers.json` 曾经被 git 跟踪，里面有 5 个上游渠道的**明文密钥**。

## 现状评估

- **仓库没有配置远端**（`git remote -v` 为空），所以这些 key **没有推送出去**，泄露面仅限本机。
- 但该文件在 git 历史里存在过 1 次提交，只要将来 `git push` 到任何远端，历史里的 key 就一起出去了。
- 已经做的处理：`git rm --cached`（文件仍在磁盘，程序照常运行）+ `.gitignore` 规则。

## 待轮换的密钥

| 环境变量 | 渠道 | 当前值（打码） | 位置 | 轮换方式 |
|---|---|---|---|---|
| `THIRD_PARTY_ARK_KEY` | 火山主账号 | `ark-4001a63c-…-71e68` | console.volcengine.com/ark | 控制台重置 API Key |
| `THIRD_PARTY_ARK_BACKUP_KEY` | 火山备份账号 | `ark-eba0b50a-…-23368` | 同上（另一个账号） | 同上 |
| `THIRD_PARTY_NEWAPI_KEY` | Dragon NewAPI | `sk-Q6a3V60n…Nf9psaegN9` | newapi.dragon3api.com | 后台重新签发 |
| `THIRD_PARTY_DRAGON_CF_KEY` | Dragon CF 备份 | 同上（**和 NewAPI 是同一个 key**） | cf.dragon3api.com | 同上 |
| `THIRD_PARTY_WANGPAI_KEY` | Wangpaiai | `wp_live_JPWXpCbg…N5Mr1S0` | wangpaiai.com | 后台重新签发 |
| `LINGJING_API_KEY` | 灵境 | （同一文件内） | mindspace.ccwu.cc | 后台重新签发 |

**注意**：`THIRD_PARTY_NEWAPI_KEY` 和 `THIRD_PARTY_DRAGON_CF_KEY` 是**同一个 key**，换个名字挂了两条线。轮换时要一起换。

## 轮换步骤

1. 到各渠道后台重置 / 重新签发 key
2. 更新 `config/wangpai-providers.json`（或改走环境变量）
3. 重启：`powershell -File scripts/down.ps1` → `scripts/up.ps1`
4. 跑一遍模型可用性抽测，确认新 key 生效：
   ```bash
   node tools/test-models.mjs image   # 抽测图片
   ```
5. 老 key 在各渠道后台**主动作废**，不要只放着不用

## 更彻底的做法（建议，非必须）

当前 key 是写死在 `config/wangpai-providers.json` 里的，程序读文件。更好的做法是
全部改走环境变量 / 系统密钥库，文件里只留变量名。这样即使文件泄露也没有实际凭据。

## 历史清理（可选）

因为只有 1 次提交包含这些文件，可以用 `git filter-repo` 或 BFG 把它从历史里抹掉：

```bash
# 需要先安装 git-filter-repo
git filter-repo --path config/wangpai-providers.json --path config/env.txt --invert-paths
```

**前提**：确认没有任何协作方 clone 过这个仓库。如果已经有人 clone 过，重写历史意义不大，
应以**轮换密钥**为主。

## 长期防线

- `.gitignore` 已加：`config/*.json`、`config/env.txt`、`config/*.txt`
- 提交前自查：`git diff --cached | findstr /i "sk- ark- wp_live_"` 应该没有输出
- 考虑加 pre-commit hook 自动扫密钥
