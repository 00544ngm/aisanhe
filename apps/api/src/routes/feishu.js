import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

const FEISHU_BASE_API = 'https://base-api.feishu.cn/open-apis';

/**
 * 飞书多维表格边栏插件后端代理（支持 Personal Base Token 本地身份）。
 *
 * 为什么走后端代理：
 *  1. 浏览器直连 base-api.feishu.cn 会被 CORS 拦截；
 *  2. 读取附件原图、把 SanHe AI 生成图上传回飞书素材库并写入记录附件列，
 *     在服务端转存最稳定，不暴露浏览器跨域问题。
 */
export function createFeishuRouter({ requireAuth, send, err, VAR_DIR }) {
  const r = express.Router();

  const parseCfg = (req) => {
    const token = String(req.headers['x-feishu-token'] || req.body?.token || '').trim();
    const appToken = String(req.headers['x-feishu-app'] || req.body?.appToken || req.query?.appToken || '').trim();
    const tableId = String(req.headers['x-feishu-table'] || req.body?.tableId || req.query?.tableId || '').trim();
    return { token, appToken, tableId };
  };

  /** GET /api/feishu/verify —— 校验 SanHe API Key 或当前登录态，返回账号与剩余积分 */
  r.get('/feishu/verify', requireAuth, (req, res) => {
    send(res, 200, {
      ok: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        credits: req.user.credits,
      },
    });
  });

  /** GET /api/feishu/tables —— 列出当前多维表格的所有数据表 */
  r.get('/feishu/tables', requireAuth, async (req, res) => {
    const { token, appToken } = parseCfg(req);
    if (!token || !appToken) return err(res, 400, '请提供飞书 Personal Base Token 与 App Token');
    try {
      const resp = await fetch(`${FEISHU_BASE_API}/bitable/v1/apps/${encodeURIComponent(appToken)}/tables?page_size=50`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.code !== 0) return err(res, 502, `飞书接口异常：${data.msg || resp.status}`);
      send(res, 200, { ok: true, tables: data.data?.items || [] });
    } catch (e) {
      err(res, 502, `连接飞书失败：${e?.message || e}`);
    }
  });

  /** GET /api/feishu/records —— 拉取指定表的字段与前 50 条记录 */
  r.get('/feishu/records', requireAuth, async (req, res) => {
    const { token, appToken, tableId } = parseCfg(req);
    if (!token || !appToken || !tableId) return err(res, 400, '缺少 token / appToken / tableId');
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [fResp, rResp] = await Promise.all([
        fetch(`${FEISHU_BASE_API}/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/fields?page_size=100`, {
          headers, signal: AbortSignal.timeout(15_000),
        }),
        fetch(`${FEISHU_BASE_API}/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records?page_size=50`, {
          headers, signal: AbortSignal.timeout(15_000),
        }),
      ]);
      const fData = await fResp.json().catch(() => ({}));
      const rData = await rResp.json().catch(() => ({}));
      if (!fResp.ok || fData.code !== 0) return err(res, 502, `读取字段失败：${fData.msg || fResp.status}`);
      if (!rResp.ok || rData.code !== 0) return err(res, 502, `读取记录失败：${rData.msg || rResp.status}`);
      send(res, 200, {
        ok: true,
        fields: fData.data?.items || [],
        records: rData.data?.items || [],
        total: rData.data?.total ?? 0,
      });
    } catch (e) {
      err(res, 502, `读取飞书记录失败：${e?.message || e}`);
    }
  });

  /** POST /api/feishu/download-attachment —— 下载飞书附件并转为 dataURL 供 SanHe AI 生图使用 */
  r.post('/feishu/download-attachment', requireAuth, async (req, res) => {
    const { token } = parseCfg(req);
    const fileUrl = String(req.body?.url || '').trim();
    const fileToken = String(req.body?.fileToken || '').trim();
    if (!token || (!fileUrl && !fileToken)) return err(res, 400, '缺少飞书附件信息');
    try {
      const targetUrl = fileUrl || `${FEISHU_BASE_API}/drive/v1/medias/${encodeURIComponent(fileToken)}/download`;
      const resp = await fetch(targetUrl, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30_000),
      });
      if (!resp.ok) return err(res, 502, `下载飞书附件失败 HTTP ${resp.status}`);
      const ct = String(resp.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      const buf = Buffer.from(await resp.arrayBuffer());
      if (!buf.length || buf.length > 12 * 1024 * 1024) return err(res, 400, '附件体积不合法');
      send(res, 200, { ok: true, dataUrl: `data:${ct};base64,${buf.toString('base64')}` });
    } catch (e) {
      err(res, 502, `下载飞书附件失败：${e?.message || e}`);
    }
  });

  /**
   * POST /api/feishu/write-back —— 把 SanHe AI 生成的 1~5 张结果图上传到飞书并回写到对应记录的附件列 + 状态列 + 任务ID列
   * body: { token, appToken, tableId, recordId, imageUrl?, imageUrls?, targetFieldName, statusFieldName?, statusValue?, modelFieldName?, modelName?, taskIdFieldName?, taskIdValue? }
   */
  r.post('/feishu/write-back', requireAuth, async (req, res) => {
    const { token, appToken, tableId } = parseCfg(req);
    const {
      recordId, imageUrl, imageUrls, targetFieldName,
      statusFieldName, statusValue, modelFieldName, modelName, taskIdFieldName, taskIdValue,
    } = req.body || {};
    const urlList = Array.isArray(imageUrls) && imageUrls.length
      ? imageUrls.map(String).filter(Boolean).slice(0, 10)
      : imageUrl ? [String(imageUrl)] : [];
    if (!token || !appToken || !tableId || !recordId || !urlList.length || !targetFieldName) {
      return err(res, 400, '缺少回写必填参数');
    }

    try {
      const uploadedTokens = [];
      for (let i = 0; i < urlList.length; i += 1) {
        const rawUrl = urlList[i];
        let buf = null;
        let ext = 'png';
        let mime = 'image/png';
        const localMatch = /\/media-cache\/([a-zA-Z0-9._-]+)/.exec(rawUrl);
        if (localMatch && VAR_DIR) {
          const filePath = path.join(VAR_DIR, 'media-cache', localMatch[1]);
          if (fs.existsSync(filePath)) {
            buf = fs.readFileSync(filePath);
            ext = path.extname(filePath).slice(1).toLowerCase() || 'png';
            mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
          }
        }
        if (!buf) {
          const dl = await fetch(rawUrl, { signal: AbortSignal.timeout(60_000) });
          if (!dl.ok) return err(res, 502, `读取生成图失败 HTTP ${dl.status}`);
          buf = Buffer.from(await dl.arrayBuffer());
          const ct = String(dl.headers.get('content-type') || 'image/png').toLowerCase();
          if (ct.includes('jpeg') || ct.includes('jpg')) { ext = 'jpg'; mime = 'image/jpeg'; }
          else if (ct.includes('webp')) { ext = 'webp'; mime = 'image/webp'; }
        }

        const fileName = `sanhe-opt-${Date.now()}-${i + 1}.${ext}`;
        const form = new FormData();
        form.append('file_name', fileName);
        form.append('parent_type', 'bitable_image');
        form.append('parent_node', appToken);
        form.append('size', String(buf.length));
        form.append('file', new Blob([buf], { type: mime }), fileName);

        const upResp = await fetch(`${FEISHU_BASE_API}/drive/v1/medias/upload_all`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(60_000),
        });
        const upData = await upResp.json().catch(() => ({}));
        const fileToken = upData?.data?.file_token;
        if (!upResp.ok || upData.code !== 0 || !fileToken) {
          return err(res, 502, `上传第 ${i + 1} 张图片到飞书失败：${upData.msg || upResp.status}`);
        }
        uploadedTokens.push({ file_token: fileToken });
      }

      const fields = {
        [targetFieldName]: uploadedTokens,
      };
      if (statusFieldName && statusValue) fields[statusFieldName] = statusValue;
      if (modelFieldName && modelName) fields[modelFieldName] = modelName;
      if (taskIdFieldName && taskIdValue) fields[taskIdFieldName] = String(taskIdValue);

      const putResp = await fetch(
        `${FEISHU_BASE_API}/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/${encodeURIComponent(recordId)}`,
        {
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ fields }),
          signal: AbortSignal.timeout(20_000),
        },
      );
      const putData = await putResp.json().catch(() => ({}));
      if (!putResp.ok || putData.code !== 0) {
        return err(res, 502, `回写飞书记录失败：${putData.msg || putResp.status}`);
      }

      send(res, 200, { ok: true, count: uploadedTokens.length, fileTokens: uploadedTokens.map((x) => x.file_token), record: putData.data?.record || null });
    } catch (e) {
      err(res, 502, `回写飞书失败：${e?.message || e}`);
    }
  });

  return r;
}
