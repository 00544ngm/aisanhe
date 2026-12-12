'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  submitImage,
  loadModelArgSpecs,
  loadModels,
  type ModelArgSpec,
  type ModelOption,
} from '@/components/ecommerce-next/api';

function buildOptimizePrompt(opts: {
  extra: string;
  brand?: string;
  hasStyleAnchor?: boolean;
  styleHint?: string;
}): string {
  const parts = [
    '专业电商商品主图商业摄影精修优化：严格保持参考图中的商品主体外观、比例、结构、材质、颜色及原有包装文字/Logo 完整清晰一致，不做变形或篡改。',
    opts.extra,
    opts.brand ? `品牌：${opts.brand}。` : '',
    opts.hasStyleAnchor
      ? '请以第 2 张参考图的影棚布光、色调、氛围与商业摄影质感作为整组主图的统一风格基准，仅替换第 1 张参考图中的主体商品并保持构图干净高级。'
      : opts.styleHint || '',
  ].filter(Boolean);
  return parts.join(' ');
}

type FeishuTable = { table_id: string; name: string };
type FeishuField = { field_id: string; field_name: string; type: number; ui_type?: string };
type FeishuAttachment = {
  file_token: string;
  name: string;
  url?: string;
  tmp_url?: string;
  type?: string;
};
type FeishuRecord = {
  record_id: string;
  fields: Record<string, unknown>;
};

type RowStatus = 'idle' | 'running' | 'done' | 'error';
type RowRunState = {
  status: RowStatus;
  message?: string;
  resultUrls?: string[];
};

type VerifiedUser = {
  id: string;
  email: string;
  name?: string;
  credits?: number;
};

const STORAGE_KEY = 'sanhe.feishu.plugin.v2';
const API_KEY_STORAGE = 'sanhe.feishu.apiKey';

const POS_LABELS = ['第1张', '第2张', '第3张', '第4张', '第5张'];
const POS_MAP: Record<string, number> = {
  第一张: 0, '第1张': 0, '1': 0, 图1: 0, 主图1: 0,
  第二张: 1, '第2张': 1, '2': 1, 图2: 1, 主图2: 1,
  第三张: 2, '第3张': 2, '3': 2, 图3: 2, 主图3: 2,
  第四张: 3, '第4张': 3, '4': 3, 图4: 3, 主图4: 3,
  第五张: 4, '第5张': 4, '5': 4, 图5: 4, 主图5: 4,
};

function parseFeishuUrl(raw: string): { appToken: string; tableId: string } {
  const s = raw.trim();
  const appMatch = /\/base\/([A-Za-z0-9]+)/.exec(s);
  const tblMatch = /[?&]table=([A-Za-z0-9]+)/.exec(s);
  return {
    appToken: appMatch?.[1] || '',
    tableId: tblMatch?.[1] || '',
  };
}

function textOf(val: unknown): string {
  if (val == null) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) {
    return val
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          return String(o.text ?? o.link ?? o.name ?? '');
        }
        return '';
      })
      .filter(Boolean)
      .join(' ')
      .trim();
  }
  if (typeof val === 'object') {
    const o = val as Record<string, unknown>;
    return String(o.text ?? o.link ?? o.name ?? '').trim();
  }
  return '';
}

function attachmentsOf(val: unknown): FeishuAttachment[] {
  if (!Array.isArray(val)) return [];
  return val.filter(
    (x): x is FeishuAttachment => Boolean(x && typeof x === 'object' && 'file_token' in x),
  );
}

function parsePositionField(val: unknown): number[] {
  const items: string[] = [];
  if (Array.isArray(val)) {
    for (const v of val) {
      const t = textOf(v);
      if (t) items.push(...t.split(/[,，、\s]+/));
    }
  } else if (typeof val === 'string') {
    items.push(...val.split(/[,，、\s]+/));
  }
  const indices: number[] = [];
  for (const it of items) {
    const k = it.trim();
    if (k in POS_MAP && !indices.includes(POS_MAP[k])) {
      indices.push(POS_MAP[k]);
    }
  }
  return indices.sort((a, b) => a - b);
}

export function FeishuSidebarPlugin() {
  // 宿主环境：是否在飞书多维表格侧边栏 iframe 中运行
  const [inFeishuHost, setInFeishuHost] = useState(false);
  const [sdkStatus, setSdkStatus] = useState<'detecting' | 'connected' | 'standalone'>('detecting');
  const [activeFeishuRecordId, setActiveFeishuRecordId] = useState('');

  // API 配置（1:1 笑驴：SanHe API Key + 飞书授权码）
  const [apiKey, setApiKey] = useState('');
  const [verifiedUser, setVerifiedUser] = useState<VerifiedUser | null>(null);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [token, setToken] = useState('');
  const [tableUrl, setTableUrl] = useState('');
  const [appToken, setAppToken] = useState('');
  const [tableId, setTableId] = useState('');
  const [apiConfigOpen, setApiConfigOpen] = useState(true);

  // 飞书表结构 & 记录
  const [tables, setTables] = useState<FeishuTable[]>([]);
  const [fields, setFields] = useState<FeishuField[]>([]);
  const [records, setRecords] = useState<FeishuRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');

  // 工具配置（字段映射，1:1 笑驴面板）
  const [statusField, setStatusField] = useState('');
  const [sourceField, setSourceField] = useState('');
  const [targetField, setTargetField] = useState('');
  const [taskIdField, setTaskIdField] = useState('');
  const [pickPosField, setPickPosField] = useState('');

  // 工具参数（选位置 + 模型 + 比例 + 画风）
  const [posMode, setPosMode] = useState<'column' | 'manual'>('manual');
  const [manualPositions, setManualPositions] = useState<number[]>([0]);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [specs, setSpecs] = useState<Record<string, ModelArgSpec>>({});
  const [model, setModel] = useState('');
  const [ratio, setRatio] = useState('1:1');
  const [extraReq, setExtraReq] = useState('');
  const [unifiedStyle, setUnifiedStyle] = useState(true);

  // 记录勾选与运行态
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [rowStates, setRowStates] = useState<Record<string, RowRunState>>({});
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);

  // 带鉴权头的 fetch 助手
  const authHeaders = useCallback(
    (overrideKey?: string): Record<string, string> => {
      const k = (overrideKey ?? apiKey).trim();
      const h: Record<string, string> = {};
      if (k) h.Authorization = `Bearer ${k}`;
      return h;
    },
    [apiKey],
  );

  // 校验 SanHe API Key（或浏览器已有登录态）
  const verifyApiKey = useCallback(
    async (keyToCheck?: string, silent = false) => {
      const k = (keyToCheck ?? apiKey).trim();
      if (!silent) setVerifyingKey(true);
      try {
        if (typeof window !== 'undefined' && k) {
          window.localStorage.setItem(API_KEY_STORAGE, k);
        }
        const resp = await fetch('/api/feishu/verify', {
          credentials: 'include',
          headers: k ? { Authorization: `Bearer ${k}` } : {},
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.ok) {
          setVerifiedUser(null);
          if (!silent) setLoadError(data?.error || 'API Key 验证失败，请检查是否正确');
          return false;
        }
        setVerifiedUser(data.user || null);
        setLoadError('');
        if (!silent) {
          setNotice(`验证成功：${data.user?.email || '已登录'}（剩余 ${data.user?.credits ?? 0} 积分）`);
          if (token.trim()) setApiConfigOpen(false);
        }
        return true;
      } catch (e) {
        setVerifiedUser(null);
        if (!silent) setLoadError(e instanceof Error ? e.message : '网络异常，验证失败');
        return false;
      } finally {
        if (!silent) setVerifyingKey(false);
      }
    },
    [apiKey, token],
  );

  // 1) 初始化：读取本地持久化配置
  useEffect(() => {
    try {
      const savedKey = window.localStorage.getItem(API_KEY_STORAGE) || '';
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (savedKey) setApiKey(savedKey);
      if (raw) {
        const s = JSON.parse(raw) as Record<string, unknown>;
        if (typeof s.token === 'string') setToken(s.token);
        if (typeof s.tableUrl === 'string') setTableUrl(s.tableUrl);
        if (typeof s.appToken === 'string') setAppToken(s.appToken);
        if (typeof s.tableId === 'string') setTableId(s.tableId);
        if (typeof s.model === 'string') setModel(s.model);
        if (typeof s.ratio === 'string') setRatio(s.ratio);
        if (typeof s.extraReq === 'string') setExtraReq(s.extraReq);
        if (typeof s.posMode === 'string' && (s.posMode === 'column' || s.posMode === 'manual')) {
          setPosMode(s.posMode);
        }
        if (Array.isArray(s.manualPositions) && s.manualPositions.length) {
          setManualPositions(s.manualPositions.map(Number).filter((n) => n >= 0 && n <= 4));
        }
      }
      // 自动尝试验证（API Key 或同源 Cookie）
      void verifyApiKey(savedKey, true);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2) 初始化：探测官方飞书多维表格 JS SDK（@lark-base-open/js-sdk）
  useEffect(() => {
    let cancelled = false;
    let offSelection: (() => void) | undefined;

    (async () => {
      try {
        const sdk = await import('@lark-base-open/js-sdk');
        const bitable = sdk?.bitable;
        if (!bitable?.base) {
          if (!cancelled) setSdkStatus('standalone');
          return;
        }
        // 给宿主 2.5s 响应时间；独立浏览器打开时会超时并平滑回退到独立模式
        const sel = await Promise.race([
          bitable.base.getSelection(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
        ]);
        if (cancelled) return;
        if (sel && sel.baseId && sel.tableId) {
          setInFeishuHost(true);
          setSdkStatus('connected');
          setAppToken(sel.baseId);
          setTableId(sel.tableId);
          if (sel.recordId) setActiveFeishuRecordId(sel.recordId);

          // 同步表格列表
          try {
            const metas = await bitable.base.getTableMetaList();
            if (!cancelled && Array.isArray(metas) && metas.length) {
              setTables(metas.map((m) => ({ table_id: m.id, name: m.name })));
            }
          } catch { /* ignore */ }

          // 监听用户在飞书里切换数据表或选中记录
          try {
            offSelection = bitable.base.onSelectionChange((ev) => {
              const d = ev?.data;
              if (!d) return;
              if (d.baseId) setAppToken(d.baseId);
              if (d.tableId) setTableId(d.tableId);
              if (d.recordId) setActiveFeishuRecordId(d.recordId);
            });
          } catch { /* ignore */ }
        } else {
          setSdkStatus('standalone');
        }
      } catch {
        if (!cancelled) setSdkStatus('standalone');
      }
    })();

    return () => {
      cancelled = true;
      if (offSelection) {
        try { offSelection(); } catch { /* ignore */ }
      }
    };
  }, []);

  // 持久化配置
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ token, tableUrl, appToken, tableId, model, ratio, extraReq, posMode, manualPositions }),
      );
    } catch { /* ignore */ }
  }, [token, tableUrl, appToken, tableId, model, ratio, extraReq, posMode, manualPositions]);

  // 3) 加载 SanHe 模型列表（在校验通过后拉取，优先支持参考图的模型）
  const loadModelList = useCallback(async () => {
    try {
      const [mList, sp] = await Promise.all([loadModels(), loadModelArgSpecs()]);
      const imgs = mList.filter((m) => m.outputType === 'imageUrl');
      setModels(imgs);
      setSpecs(sp);
      setModel((cur) => {
        if (cur && imgs.some((m) => m.displayName === cur)) return cur;
        const preferred =
          imgs.find((m) => m.displayName.includes('TA · Seedream 5.5')) ||
          imgs.find((m) => m.displayName.includes('HS · Seedream 5.5')) ||
          imgs.find((m) => sp[m.displayName]?.supportsRef !== false) ||
          imgs[0];
        return preferred?.displayName || '';
      });
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (verifiedUser) {
      void loadModelList();
    }
  }, [verifiedUser, loadModelList]);

  // 自动识别附件列、状态列、任务ID列、勾选优化图片列
  const attachmentFields = useMemo(
    () => fields.filter((f) => f.type === 17 || f.ui_type === 'Attachment'),
    [fields],
  );

  // 拉取飞书表列表与记录
  const fetchFeishuData = useCallback(
    async (overrideApp?: string, overrideTable?: string) => {
      const a = (overrideApp ?? appToken).trim();
      const t = (overrideTable ?? tableId).trim();
      const tk = token.trim();
      if (!tk || !a) return;
      setLoadingRecords(true);
      setLoadError('');
      try {
        const tResp = await fetch(`/api/feishu/tables?appToken=${encodeURIComponent(a)}`, {
          credentials: 'include',
          headers: { ...authHeaders(), 'x-feishu-token': tk },
        });
        const tData = await tResp.json().catch(() => ({}));
        if (!tResp.ok) throw new Error(tData?.error || `读取数据表失败 (${tResp.status})`);
        const list: FeishuTable[] = tData.tables || [];
        setTables(list);
        const targetTid = t || list[0]?.table_id || '';
        if (targetTid && targetTid !== tableId) setTableId(targetTid);
        if (!targetTid) {
          setRecords([]);
          setFields([]);
          return;
        }

        const rResp = await fetch(
          `/api/feishu/records?appToken=${encodeURIComponent(a)}&tableId=${encodeURIComponent(targetTid)}`,
          {
            credentials: 'include',
            headers: { ...authHeaders(), 'x-feishu-token': tk },
          },
        );
        const rData = await rResp.json().catch(() => ({}));
        if (!rResp.ok) throw new Error(rData?.error || `读取记录失败 (${rResp.status})`);

        const fList: FeishuField[] = rData.fields || [];
        const rList: FeishuRecord[] = rData.records || [];
        setFields(fList);
        setRecords(rList);

        // 智能自动匹配字段（兼容 笑驴「惠格买家秀+主图优化」 与 「Uplift 上架台账」）
        const att = fList.filter((f) => f.type === 17 || f.ui_type === 'Attachment');
        const autoSrc =
          att.find((f) => /商品主图|原商品主图|原图|参考图/.test(f.field_name))?.field_name ||
          att[0]?.field_name ||
          '';
        const autoDst =
          att.find((f) => /图片优化结果|优化后主图|优化图|结果图|成品/.test(f.field_name))?.field_name ||
          att.find((f) => f.field_name !== autoSrc)?.field_name ||
          att[0]?.field_name ||
          '';
        const autoStatus =
          fList.find((f) => /^状态$|优化状态|任务状态/.test(f.field_name))?.field_name || '';
        const autoTaskId =
          fList.find((f) => /任务id|任务ID|task/i.test(f.field_name))?.field_name || '';
        const autoPickPos =
          fList.find((f) => /勾选优化图片|优化位置|选择位置/.test(f.field_name))?.field_name || '';

        setSourceField((cur) => (cur && fList.some((f) => f.field_name === cur) ? cur : autoSrc));
        setTargetField((cur) => (cur && fList.some((f) => f.field_name === cur) ? cur : autoDst));
        setStatusField((cur) => (cur && fList.some((f) => f.field_name === cur) ? cur : autoStatus));
        setTaskIdField((cur) => (cur && fList.some((f) => f.field_name === cur) ? cur : autoTaskId));
        setPickPosField((cur) => (cur && fList.some((f) => f.field_name === cur) ? cur : autoPickPos));
        if (autoPickPos) setPosMode('column');

        // 默认勾选：如果飞书里当前选中了某行，勾选该行；否则勾选有原图且尚未完成的记录
        const nextSel: Record<string, boolean> = {};
        if (activeFeishuRecordId && rList.some((r) => r.record_id === activeFeishuRecordId)) {
          nextSel[activeFeishuRecordId] = true;
        } else {
          for (const rec of rList) {
            const hasImg = autoSrc && attachmentsOf(rec.fields[autoSrc]).length > 0;
            const st = autoStatus ? textOf(rec.fields[autoStatus]) : '';
            if (hasImg && !/完成|已优化/.test(st)) {
              nextSel[rec.record_id] = true;
            }
          }
        }
        setSelectedIds(nextSel);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : String(e));
      } finally {
        setLoadingRecords(false);
      }
    },
    [appToken, tableId, token, authHeaders, activeFeishuRecordId],
  );

  // 当已验证且具备 token + appToken 时自动拉取表格数据
  useEffect(() => {
    if (verifiedUser && token.trim() && appToken.trim()) {
      void fetchFeishuData(appToken, tableId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifiedUser, appToken, tableId]);

  // 计算每条记录要优化的图片位置（0-based）
  const getTargetIndicesForRecord = useCallback(
    (rec: FeishuRecord, totalAtts: number): number[] => {
      if (totalAtts <= 0) return [];
      let raw: number[] = [];
      if (posMode === 'column' && pickPosField) {
        raw = parsePositionField(rec.fields[pickPosField]);
      }
      if (!raw.length) {
        raw = manualPositions.length ? manualPositions : [0];
      }
      const valid = raw.filter((idx) => idx >= 0 && idx < totalAtts);
      return valid.length ? valid : [0];
    },
    [posMode, pickPosField, manualPositions],
  );

  // 从记录中下载对应位置的所有原图（1~5 张）
  const resolveRecordImages = async (
    rec: FeishuRecord,
  ): Promise<{ dataUrl: string; posIdx: number }[]> => {
    const out: { dataUrl: string; posIdx: number }[] = [];
    if (sourceField) {
      const atts = attachmentsOf(rec.fields[sourceField]);
      const indices = getTargetIndicesForRecord(rec, atts.length);
      for (const idx of indices.slice(0, 5)) {
        const att = atts[idx];
        if (!att) continue;
        const resp = await fetch('/api/feishu/download-attachment', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            token: token.trim(),
            fileToken: att.file_token,
            url: att.tmp_url || att.url || '',
          }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.dataUrl) {
          throw new Error(data?.error || `下载第 ${idx + 1} 张附件原图失败`);
        }
        out.push({ dataUrl: String(data.dataUrl), posIdx: idx });
      }
    }
    return out;
  };

  // 获取模型字段名（若表里有「使用模型」列则一并回写）
  const modelFieldName = useMemo(
    () => fields.find((f) => /使用模型|模型/.test(f.field_name))?.field_name || '',
    [fields],
  );
  const reqFieldName = useMemo(
    () => fields.find((f) => /优化要求|人群|卖点|备注|prompt/i.test(f.field_name))?.field_name || '',
    [fields],
  );
  const brandFieldName = useMemo(
    () => fields.find((f) => /品牌|Brand/i.test(f.field_name))?.field_name || '',
    [fields],
  );
  const titleFieldName = useMemo(
    () =>
      fields.find((f) => /商品ID|SKU|商品名|标题|名称/i.test(f.field_name))?.field_name ||
      fields.find((f) => f.type === 1)?.field_name ||
      '',
    [fields],
  );

  // 核心执行：批量优化已勾选记录并回写飞书
  const runBatchOptimize = async () => {
    const targets = records.filter((r) => selectedIds[r.record_id]);
    if (!targets.length) {
      setLoadError('请先勾选至少一条记录');
      return;
    }
    if (!verifiedUser) {
      setLoadError('请先在上方填写并验证 SanHe API Key');
      setApiConfigOpen(true);
      return;
    }
    if (!token.trim() || !appToken.trim() || !tableId.trim()) {
      setLoadError('请先填写飞书授权码（pt-...）并确认数据表');
      setApiConfigOpen(true);
      return;
    }
    if (!sourceField || !targetField) {
      setLoadError('请在「工具配置」中选择商品主图列和图片优化结果列');
      return;
    }
    if (!model) {
      setLoadError('请选择生图模型');
      return;
    }

    stopRef.current = false;
    setRunning(true);
    setLoadError('');
    setNotice('');
    let styleAnchorUrl = '';
    let doneCount = 0;

    for (const rec of targets) {
      if (stopRef.current) break;
      const rid = rec.record_id;
      setRowStates((prev) => ({ ...prev, [rid]: { status: 'running', message: '读取飞书原图...' } }));

      try {
        const srcImgs = await resolveRecordImages(rec);
        if (!srcImgs.length) {
          throw new Error(`「${sourceField}」列未找到图片附件`);
        }

        const rowReq = [reqFieldName ? textOf(rec.fields[reqFieldName]) : '', extraReq.trim()]
          .filter(Boolean)
          .join('；');
        const brand = brandFieldName ? textOf(rec.fields[brandFieldName]) : '';
        const prompt = buildOptimizePrompt({
          extra: rowReq || '提升商业摄影光影质感与商品清晰度，保留商品外观、结构与包装文字完全一致',
          brand,
          hasStyleAnchor: Boolean(unifiedStyle && styleAnchorUrl),
          styleHint: unifiedStyle ? '整组商品主图保持同一影棚光线、色调与商业质感' : '',
        });

        const resultUrls: string[] = [];
        for (let idx = 0; idx < srcImgs.length; idx += 1) {
          if (stopRef.current) break;
          const item = srcImgs[idx];
          setRowStates((prev) => ({
            ...prev,
            [rid]: {
              status: 'running',
              message: `优化第 ${item.posIdx + 1} 张（${idx + 1}/${srcImgs.length}）...`,
              resultUrls: [...resultUrls],
            },
          }));
          const references =
            unifiedStyle && styleAnchorUrl ? [item.dataUrl, styleAnchorUrl] : [item.dataUrl];
          const gens = await submitImage({
            module: 'optimize',
            prompt,
            model,
            ratio,
            references,
          });
          const gen = gens[0];
          if (!gen?.url) throw new Error(`第 ${item.posIdx + 1} 张模型未返回图片`);
          resultUrls.push(gen.url);
          if (unifiedStyle && !styleAnchorUrl) {
            styleAnchorUrl = gen.url;
          }
        }

        if (stopRef.current || !resultUrls.length) break;

        setRowStates((prev) => ({
          ...prev,
          [rid]: { status: 'running', message: `回写 ${resultUrls.length} 张图至飞书...`, resultUrls },
        }));

        const taskIdVal = `sh_${Date.now().toString(36)}_${rid.slice(-4)}`;
        const wbResp = await fetch('/api/feishu/write-back', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json', ...authHeaders() },
          body: JSON.stringify({
            token: token.trim(),
            appToken: appToken.trim(),
            tableId: tableId.trim(),
            recordId: rid,
            imageUrls: resultUrls,
            targetFieldName: targetField,
            statusFieldName: statusField || undefined,
            statusValue: '已完成',
            modelFieldName: modelFieldName || undefined,
            modelName: model,
            taskIdFieldName: taskIdField || undefined,
            taskIdValue: taskIdVal,
          }),
        });
        const wbData = await wbResp.json().catch(() => ({}));
        if (!wbResp.ok || !wbData?.ok) {
          throw new Error(wbData?.error || '回写飞书失败');
        }

        doneCount += 1;
        setRowStates((prev) => ({
          ...prev,
          [rid]: {
            status: 'done',
            message: `已回写 ${resultUrls.length} 张`,
            resultUrls,
          },
        }));
      } catch (e) {
        setRowStates((prev) => ({
          ...prev,
          [rid]: {
            status: 'error',
            message: e instanceof Error ? e.message : String(e),
          },
        }));
      }
    }

    setRunning(false);
    if (doneCount > 0) {
      setNotice(`本轮已完成 ${doneCount} 条记录并自动回写至飞书`);
      void verifyApiKey(apiKey, true);
      void fetchFeishuData();
    }
  };

  const selectedCount = useMemo(
    () => records.filter((r) => selectedIds[r.record_id]).length,
    [records, selectedIds],
  );

  const toggleManualPos = (idx: number) => {
    setManualPositions((prev) => {
      if (prev.includes(idx)) {
        return prev.length > 1 ? prev.filter((x) => x !== idx) : prev;
      }
      return [...prev, idx].sort((a, b) => a - b);
    });
  };

  const handlePasteUrl = (val: string) => {
    setTableUrl(val);
    const parsed = parseFeishuUrl(val);
    if (parsed.appToken) setAppToken(parsed.appToken);
    if (parsed.tableId) setTableId(parsed.tableId);
  };

  const selectAll = () => {
    const m: Record<string, boolean> = {};
    for (const r of records) m[r.record_id] = true;
    setSelectedIds(m);
  };

  const selectPendingOnly = () => {
    const m: Record<string, boolean> = {};
    for (const r of records) {
      const hasImg = sourceField && attachmentsOf(r.fields[sourceField]).length > 0;
      const st = statusField ? textOf(r.fields[statusField]) : '';
      if (hasImg && !/完成|已优化/.test(st)) m[r.record_id] = true;
    }
    setSelectedIds(m);
  };

  const clearSelection = () => setSelectedIds({});

  return (
    <div className="sh-fs-root">
      <style>{`
        .sh-fs-root {
          min-height: 100vh;
          background: #f5f6f8;
          color: #1f2329;
          padding: 10px;
          font-size: 12px;
          line-height: 1.5;
          font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
          box-sizing: border-box;
        }
        .sh-fs-root *, .sh-fs-root *::before, .sh-fs-root *::after {
          box-sizing: border-box;
        }
        .sh-fs-wrap {
          max-width: 440px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .sh-fs-card {
          background: #ffffff;
          border: 1px solid #e5e6eb;
          border-radius: 10px;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
          overflow: hidden;
        }
        .sh-fs-pad { padding: 12px; }
        .sh-fs-stack { display: flex; flex-direction: column; gap: 10px; }
        .sh-fs-row { display: flex; align-items: center; gap: 8px; }
        .sh-fs-between { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .sh-fs-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .sh-fs-title { font-size: 13px; font-weight: 600; color: #1f2329; }
        .sh-fs-sec { font-size: 12px; font-weight: 600; color: #1f2329; }
        .sh-fs-label { display: block; font-size: 11px; color: #4e5969; margin-bottom: 4px; font-weight: 500; }
        .sh-fs-req { color: #f53f3f; margin-right: 2px; }
        .sh-fs-muted { font-size: 11px; color: #8f959e; margin: 0; }
        .sh-fs-badge {
          display: inline-flex;
          align-items: center;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 10px;
          font-weight: 500;
          white-space: nowrap;
        }
        .sh-fs-badge-ok { background: #e8ffea; color: #009a29; border: 1px solid #aff0b5; }
        .sh-fs-badge-warn { background: #fff7e8; color: #d25f00; border: 1px solid #ffd591; }
        .sh-fs-badge-gray { background: #f2f3f5; color: #646a73; border: 1px solid #e5e6eb; }
        .sh-fs-input, .sh-fs-select {
          width: 100%;
          height: 30px;
          padding: 0 8px;
          border: 1px solid #d0d3d6;
          border-radius: 6px;
          background: #ffffff;
          color: #1f2329;
          font-size: 11px;
          outline: none;
          transition: border-color .15s, box-shadow .15s;
        }
        .sh-fs-input:focus, .sh-fs-select:focus {
          border-color: #1677ff;
          box-shadow: 0 0 0 2px rgba(22, 119, 255, 0.12);
        }
        .sh-fs-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          height: 30px;
          padding: 0 10px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 500;
          cursor: pointer;
          white-space: nowrap;
          border: 1px solid transparent;
          transition: background .15s, border-color .15s, opacity .15s;
        }
        .sh-fs-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .sh-fs-btn-primary { background: #1677ff; color: #ffffff; }
        .sh-fs-btn-primary:hover:not(:disabled) { background: #0958d9; }
        .sh-fs-btn-danger { background: #f53f3f; color: #ffffff; }
        .sh-fs-btn-danger:hover:not(:disabled) { background: #cb2634; }
        .sh-fs-btn-outline { background: #ffffff; color: #1677ff; border-color: #1677ff; }
        .sh-fs-btn-outline:hover:not(:disabled) { background: #e6f4ff; }
        .sh-fs-btn-ghost { background: #ffffff; color: #1f2329; border-color: #d0d3d6; }
        .sh-fs-btn-ghost:hover:not(:disabled) { background: #f2f3f5; }
        .sh-fs-cta {
          width: 100%;
          height: 36px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
        }
        .sh-fs-link {
          color: #1677ff;
          font-size: 11px;
          text-decoration: none;
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
        }
        .sh-fs-link:hover { text-decoration: underline; }
        .sh-fs-seg {
          display: inline-flex;
          border: 1px solid #d0d3d6;
          border-radius: 6px;
          overflow: hidden;
          background: #ffffff;
        }
        .sh-fs-seg button {
          border: none;
          padding: 3px 8px;
          font-size: 10px;
          cursor: pointer;
          background: transparent;
          color: #646a73;
        }
        .sh-fs-seg button.active {
          background: #1677ff;
          color: #ffffff;
          font-weight: 500;
        }
        .sh-fs-pills { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
        .sh-fs-pill {
          height: 26px;
          padding: 0 10px;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 500;
          border: 1px solid #d0d3d6;
          background: #ffffff;
          color: #4e5969;
          cursor: pointer;
          transition: all .15s;
        }
        .sh-fs-pill.active {
          background: #e6f4ff;
          border-color: #1677ff;
          color: #1677ff;
        }
        .sh-fs-list {
          max-height: 250px;
          overflow-y: auto;
          border: 1px solid #eceef2;
          border-radius: 8px;
        }
        .sh-fs-item {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          padding: 8px 10px;
          border-bottom: 1px solid #f2f3f5;
        }
        .sh-fs-item:last-child { border-bottom: none; }
        .sh-fs-item.active { background: #f0f7ff; }
        .sh-fs-alert-err {
          padding: 8px 10px;
          border-radius: 6px;
          background: #fff2f0;
          border: 1px solid #ffccc7;
          color: #cf1322;
          font-size: 11px;
        }
        .sh-fs-alert-ok {
          padding: 8px 10px;
          border-radius: 6px;
          background: #f6ffed;
          border: 1px solid #b7eb8f;
          color: #389e0d;
          font-size: 11px;
        }
      `}</style>

      <div className="sh-fs-wrap">
        {/* 顶部标题栏 */}
        <div className="sh-fs-card sh-fs-pad sh-fs-between">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="sh-fs-row" style={{ gap: 6 }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: '#1677ff',
                  display: 'inline-block',
                  flexShrink: 0,
                }}
              />
              <span className="sh-fs-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                SanHe AI · 飞书主图优化
              </span>
              <span
                className={`sh-fs-badge ${sdkStatus === 'connected' ? 'sh-fs-badge-ok' : 'sh-fs-badge-gray'}`}
              >
                {sdkStatus === 'connected' ? '已连接表格' : sdkStatus === 'detecting' ? '检测中...' : '独立模式'}
              </span>
            </div>
            <p className="sh-fs-muted" style={{ marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {verifiedUser
                ? `${verifiedUser.email} · 余额 ${verifiedUser.credits ?? 0} 积分`
                : '请先配置 SanHe API Key 与飞书授权码'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchFeishuData()}
            disabled={loadingRecords || !token.trim() || !appToken.trim()}
            className="sh-fs-btn sh-fs-btn-ghost"
            style={{ height: 26, padding: '0 8px' }}
          >
            {loadingRecords ? '同步中' : '刷新'}
          </button>
        </div>

        {/* 区块 1：API 配置 */}
        <div className="sh-fs-card">
          <button
            type="button"
            onClick={() => setApiConfigOpen((v) => !v)}
            className="sh-fs-between"
            style={{
              width: '100%',
              padding: '9px 12px',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            <div className="sh-fs-row" style={{ gap: 6 }}>
              <span style={{ color: '#646a73', fontSize: 10 }}>{apiConfigOpen ? '▾' : '▸'}</span>
              <span className="sh-fs-sec">API 配置</span>
              <span className={`sh-fs-badge ${verifiedUser && token.trim() ? 'sh-fs-badge-ok' : 'sh-fs-badge-warn'}`}>
                {verifiedUser && token.trim() ? '已就绪' : '待配置'}
              </span>
            </div>
            <span className="sh-fs-muted">{apiConfigOpen ? '收起' : '展开'}</span>
          </button>

          {apiConfigOpen && (
            <div className="sh-fs-pad sh-fs-stack" style={{ borderTop: '1px solid #f0f1f5', paddingTop: 10 }}>
              <div>
                <div className="sh-fs-between" style={{ marginBottom: 4 }}>
                  <label className="sh-fs-label" style={{ marginBottom: 0 }}>
                    <span className="sh-fs-req">*</span>SanHe API Key
                  </label>
                  <a
                    href="https://aisanhe.com/api-access"
                    target="_blank"
                    rel="noreferrer"
                    className="sh-fs-link"
                    style={{ fontSize: 10 }}
                  >
                    获取 API Key ↗
                  </a>
                </div>
                <div className="sh-fs-row" style={{ gap: 6 }}>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="wp_live_..."
                    className="sh-fs-input"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <button
                    type="button"
                    onClick={() => void verifyApiKey(apiKey, false)}
                    disabled={verifyingKey}
                    className="sh-fs-btn sh-fs-btn-primary"
                  >
                    {verifyingKey ? '验证中' : '保存并验证'}
                  </button>
                </div>
              </div>

              <div>
                <label className="sh-fs-label">
                  <span className="sh-fs-req">*</span>飞书授权码（Personal Base Token）
                </label>
                <div className="sh-fs-row" style={{ gap: 6 }}>
                  <input
                    type="password"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="pt-..."
                    className="sh-fs-input"
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <button
                    type="button"
                    onClick={() => void fetchFeishuData()}
                    disabled={!token.trim() || !appToken.trim() || loadingRecords}
                    className="sh-fs-btn sh-fs-btn-outline"
                  >
                    连接表格
                  </button>
                </div>
                <p className="sh-fs-muted" style={{ marginTop: 4, fontSize: 10 }}>
                  在飞书多维表格右上角「插件 → 获取授权码」中复制 pt- 开头的授权码。
                </p>
              </div>

              {!inFeishuHost && (
                <div>
                  <label className="sh-fs-label">飞书多维表格链接（独立打开时填写）</label>
                  <input
                    type="text"
                    value={tableUrl}
                    onChange={(e) => handlePasteUrl(e.target.value)}
                    placeholder="https://xxx.feishu.cn/base/...?table=..."
                    className="sh-fs-input"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 区块 2：工具配置 */}
        <div className="sh-fs-card sh-fs-pad sh-fs-stack">
          <div className="sh-fs-between">
            <span className="sh-fs-sec">工具配置</span>
            {tables.length > 0 && (
              <select
                value={tableId}
                onChange={(e) => {
                  setTableId(e.target.value);
                  void fetchFeishuData(appToken, e.target.value);
                }}
                className="sh-fs-select"
                style={{ width: 'auto', maxWidth: 180, height: 26, background: '#fafbfc' }}
              >
                {tables.map((t) => (
                  <option key={t.table_id} value={t.table_id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="sh-fs-grid2">
            <div>
              <label className="sh-fs-label">
                <span className="sh-fs-req">*</span>商品主图（原图）
              </label>
              <select
                value={sourceField}
                onChange={(e) => setSourceField(e.target.value)}
                className="sh-fs-select"
              >
                <option value="">请选择附件列</option>
                {attachmentFields.map((f) => (
                  <option key={f.field_id} value={f.field_name}>
                    {f.field_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="sh-fs-label">
                <span className="sh-fs-req">*</span>图片优化结果（回写）
              </label>
              <select
                value={targetField}
                onChange={(e) => setTargetField(e.target.value)}
                className="sh-fs-select"
              >
                <option value="">请选择附件列</option>
                {attachmentFields.map((f) => (
                  <option key={f.field_id} value={f.field_name}>
                    {f.field_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sh-fs-grid2">
            <div>
              <label className="sh-fs-label">任务状态列</label>
              <select
                value={statusField}
                onChange={(e) => setStatusField(e.target.value)}
                className="sh-fs-select"
              >
                <option value="">不回写状态</option>
                {fields.map((f) => (
                  <option key={f.field_id} value={f.field_name}>
                    {f.field_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="sh-fs-label">任务 ID 列</label>
              <select
                value={taskIdField}
                onChange={(e) => setTaskIdField(e.target.value)}
                className="sh-fs-select"
              >
                <option value="">不记录任务ID</option>
                {fields.map((f) => (
                  <option key={f.field_id} value={f.field_name}>
                    {f.field_name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 区块 3：工具参数 */}
        <div className="sh-fs-card sh-fs-pad sh-fs-stack">
          <div className="sh-fs-sec">工具参数</div>

          <div className="sh-fs-stack" style={{ gap: 6 }}>
            <div className="sh-fs-between">
              <span className="sh-fs-label" style={{ marginBottom: 0 }}>
                优化图片位置（最多5张）
              </span>
              <div className="sh-fs-seg">
                <button
                  type="button"
                  onClick={() => setPosMode('manual')}
                  className={posMode === 'manual' ? 'active' : ''}
                >
                  手动选位置
                </button>
                <button
                  type="button"
                  onClick={() => setPosMode('column')}
                  className={posMode === 'column' ? 'active' : ''}
                >
                  按表格列
                </button>
              </div>
            </div>

            {posMode === 'column' && (
              <div>
                <select
                  value={pickPosField}
                  onChange={(e) => setPickPosField(e.target.value)}
                  className="sh-fs-select"
                >
                  <option value="">请选择表格中的「勾选优化图片」列</option>
                  {fields.map((f) => (
                    <option key={f.field_id} value={f.field_name}>
                      {f.field_name}
                    </option>
                  ))}
                </select>
                <p className="sh-fs-muted" style={{ marginTop: 3, fontSize: 10 }}>
                  读取每行「第一张~第五张」多选值；若某行为空则按下方默认位置执行。
                </p>
              </div>
            )}

            <div className="sh-fs-pills">
              {POS_LABELS.map((label, idx) => {
                const active = manualPositions.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleManualPos(idx)}
                    className={`sh-fs-pill ${active ? 'active' : ''}`}
                  >
                    {label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  setManualPositions((prev) => (prev.length === 5 ? [0] : [0, 1, 2, 3, 4]))
                }
                className="sh-fs-link"
                style={{ fontSize: 11, marginLeft: 2 }}
              >
                {manualPositions.length === 5 ? '仅第1张' : '全选'}
              </button>
            </div>
          </div>

          <div className="sh-fs-row" style={{ gap: 6 }}>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="sh-fs-select"
              style={{ flex: 1, minWidth: 0 }}
            >
              {models.length === 0 && <option value="">请先验证 API Key 加载模型</option>}
              {models.map((m) => {
                const sp = specs[m.displayName];
                const disabled = sp?.supportsRef === false;
                return (
                  <option key={m.id} value={m.displayName} disabled={disabled}>
                    {m.displayName}
                    {sp?.priceCredits != null ? ` (${sp.priceCredits}积分)` : ''}
                    {disabled ? ' [仅文生]' : ''}
                  </option>
                );
              })}
            </select>
            <select
              value={ratio}
              onChange={(e) => setRatio(e.target.value)}
              className="sh-fs-select"
              style={{ width: 74, flexShrink: 0 }}
            >
              {['1:1', '3:4', '4:3', '9:16', '16:9'].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={extraReq}
            onChange={(e) => setExtraReq(e.target.value)}
            placeholder="补充优化要求（可选，如：北美沃尔玛纯白主图，保留原包装文字）"
            className="sh-fs-input"
          />

          <label className="sh-fs-row" style={{ gap: 6, fontSize: 11, color: '#4e5969', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={unifiedStyle}
              onChange={(e) => setUnifiedStyle(e.target.checked)}
              style={{ accentColor: '#1677ff', margin: 0 }}
            />
            多图统一画风（以第 1 张生成成品为整组风格基准）
          </label>
        </div>

        {/* 区块 4：待处理记录 */}
        <div className="sh-fs-card sh-fs-pad sh-fs-stack">
          <div className="sh-fs-between">
            <span className="sh-fs-sec">
              待处理记录（已选 {selectedCount}/{records.length}）
            </span>
            <div className="sh-fs-row" style={{ gap: 8 }}>
              <button type="button" onClick={selectPendingOnly} className="sh-fs-link" style={{ fontSize: 10 }}>
                选未完成
              </button>
              <button type="button" onClick={selectAll} className="sh-fs-link" style={{ fontSize: 10 }}>
                全选
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="sh-fs-link"
                style={{ fontSize: 10, color: '#8f959e' }}
              >
                清空
              </button>
            </div>
          </div>

          {records.length === 0 ? (
            <div style={{ padding: '18px 0', textAlign: 'center', fontSize: 11, color: '#8f959e' }}>
              {loadingRecords ? '正在读取飞书数据表...' : '暂无记录，请先完成上方 API 配置并连接表格'}
            </div>
          ) : (
            <div className="sh-fs-list">
              {records.map((rec, idx) => {
                const title = (titleFieldName ? textOf(rec.fields[titleFieldName]) : '') || `记录 #${idx + 1}`;
                const atts = sourceField ? attachmentsOf(rec.fields[sourceField]) : [];
                const targetIndices = getTargetIndicesForRecord(rec, atts.length);
                const stText = statusField ? textOf(rec.fields[statusField]) : '';
                const rs = rowStates[rec.record_id];
                const isActive = activeFeishuRecordId === rec.record_id;
                return (
                  <div key={rec.record_id} className={`sh-fs-item ${isActive ? 'active' : ''}`}>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIds[rec.record_id])}
                      onChange={(e) =>
                        setSelectedIds((prev) => ({ ...prev, [rec.record_id]: e.target.checked }))
                      }
                      style={{ marginTop: 2, accentColor: '#1677ff', cursor: 'pointer' }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="sh-fs-between" style={{ gap: 6 }}>
                        <span
                          style={{
                            fontWeight: 500,
                            color: '#1f2329',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {title}
                        </span>
                        <span style={{ fontSize: 10, color: '#8f959e', flexShrink: 0 }}>
                          {atts.length > 0
                            ? `${atts.length}张 · 优[${targetIndices.map((i) => i + 1).join(',')}]`
                            : '无原图'}
                        </span>
                      </div>
                      {stText && !rs && (
                        <div style={{ fontSize: 10, color: '#8f959e', marginTop: 2 }}>当前状态：{stText}</div>
                      )}
                      {rs && (
                        <div
                          style={{
                            fontSize: 10,
                            marginTop: 2,
                            color:
                              rs.status === 'done'
                                ? '#009a29'
                                : rs.status === 'error'
                                ? '#f53f3f'
                                : '#1677ff',
                          }}
                        >
                          {rs.message}
                        </div>
                      )}
                      {rs?.resultUrls && rs.resultUrls.length > 0 && (
                        <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>
                          {rs.resultUrls.map((u, i) => (
                            <a key={i} href={u} target="_blank" rel="noreferrer">
                              <img
                                src={u}
                                alt=""
                                style={{
                                  width: 40,
                                  height: 40,
                                  objectFit: 'cover',
                                  borderRadius: 4,
                                  border: '1px solid #e5e6eb',
                                }}
                              />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 主执行按钮 */}
          <div style={{ paddingTop: 2, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {!running ? (
              <button
                type="button"
                onClick={() => void runBatchOptimize()}
                disabled={selectedCount === 0}
                className="sh-fs-btn sh-fs-btn-primary sh-fs-cta"
              >
                开始优化图片（已选 {selectedCount} 条）
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  stopRef.current = true;
                }}
                className="sh-fs-btn sh-fs-btn-danger sh-fs-cta"
              >
                停止执行
              </button>
            )}
            <p className="sh-fs-muted" style={{ textAlign: 'center', fontSize: 10 }}>
              仅对当前已勾选的数据生效 · 完成后自动回写至飞书附件列
            </p>
          </div>

          {loadError && <div className="sh-fs-alert-err">{loadError}</div>}
          {notice && <div className="sh-fs-alert-ok">{notice}</div>}
        </div>
      </div>
    </div>
  );
}
