'use client';

import * as React from 'react';
import { PARAM_ICON_RATIO, PARAM_ICON_RES, Section } from './Panels';
import { Dropdown } from './Dropdown';
import { TiltRefDock } from '@/components/ui/TiltRefDock';
import { PlanEditorModal } from './PlanEditorModal';
import { KeepRefsPill, useKeepRefs } from './useKeepRefs';
import { PlanHistorySection } from './PlanHistorySection';
import {
  deletePlanHistory,
  listPlanHistory,
  savePlanHistory,
  type SavedPlanRecord,
} from './planHistoryStore';
import {
  assembleFinalSuitePrompt,
  buildFissionPrompt,
  buildSuitePlannerInstruction,
  buildSuiteSystemPrompt,
  parseSuitePlanJson,
  type SuitePlanItem,
} from './suitePrompts';
import { fileToDataUrl, submitImage, type ModelOption } from './api';
import { buildMarketDirective, type TargetMarket } from './imitatePrompt';

const RATIOS = ['1:1', '3:4', '2:3', '4:3', '3:2', '9:16', '16:9'];
const SIZES = [
  { v: '1024x1024', label: '1K' },
  { v: '1440x1440', label: '1.5K' },
  { v: '2048x2048', label: '2K' },
];
const VISION_MODELS = [
  { value: 'doubao-seed-2-1-pro-260915', label: '豆包 2.1 Pro · 最细' },
  { value: 'doubao-seed-2-1-lite-260915', label: '豆包 2.1 Lite · 推荐' },
  { value: 'doubao-seed-2-0-mini-260428', label: '豆包 2.0 Mini · 极速' },
  { value: 'grok-4.7-build-fast', label: 'Grok 4.7 · 快速' },
];
const DEFAULT_VISION_MODEL = VISION_MODELS[1].value;
const NATIONS = ['中国', '美国', '英国', '德国', '日本', '东南亚'];
const PLATFORMS = ['淘宝/天猫', '抖音电商', '拼多多', 'Amazon', 'Walmart', 'TikTok Shop'];

async function shrinkForVision(dataUrl: string, maxEdge = 1024, quality = 0.8): Promise<string> {
  if (!/^data:image\//i.test(dataUrl) || dataUrl.length < 220_000) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('load failed'));
      el.src = dataUrl;
    });
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = longest > maxEdge ? maxEdge / longest : 1;
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return dataUrl;
  }
}

function FoldField({
  label,
  filled,
  children,
}: {
  label: string;
  filled?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="ec-fold">
      <button type="button" className="ec-fold-head" data-open={open ? '1' : '0'} onClick={() => setOpen((v) => !v)}>
        <span className="ec-fold-head__left">
          <span>{label}</span>
          {filled ? <i className="ec-fold-dot" aria-hidden="true" /> : null}
        </span>
        <svg className="ec-fold-chev" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open ? <div className="ec-fold-body">{children}</div> : null}
    </div>
  );
}

export function SuitePlanPanel({
  mode,
  model,
  models,
  modelArgs,
  ratioOptions,
  onModel,
  onPending,
  onPendingDone,
  onPendingFail,
  onGenerated,
  notify,
}: {
  mode: 'detail_set' | 'material_set' | 'fission';
  model: string;
  models: ModelOption[];
  modelArgs?: string[];
  ratioOptions?: string[];
  onModel: (m: string) => void;
  onPending?: (info: { id: string; name: string }) => void;
  onPendingDone?: (id: string) => void;
  onPendingFail?: (info: { id: string; error: string; prompt?: string; onRetry?: () => void }) => void;
  onGenerated: (urls: string[], prompt?: string, sourceRefs?: string[], modeLabel?: string) => void;
  notify: (msg: string) => void;
}) {
  const [mainImgs, setMainImgs] = React.useState<string[]>([]);
  const [assistImgs, setAssistImgs] = React.useState<string[]>([]);
  const suiteKeep = useKeepRefs<string>(`suite.${mode}.main`, mainImgs, setMainImgs, 1, { flagScope: `suite.${mode}` });
  useKeepRefs<string>(`suite.${mode}.assist`, assistImgs, setAssistImgs, 5, { flagScope: `suite.${mode}`, keep: suiteKeep.keep });
  const productImgs = React.useMemo(() => [...mainImgs, ...assistImgs], [mainImgs, assistImgs]);
  const [productInfo, setProductInfo] = React.useState('商品名称：\n长宽高(cm)：');
  const [targetMarket, setTargetMarket] = React.useState<TargetMarket>('us');
  const [planCount, setPlanCount] = React.useState<number>(mode === 'detail_set' ? 5 : 7);
  const [nation, setNation] = React.useState('美国');
  const [platform, setPlatform] = React.useState('Amazon');
  const [brandName, setBrandName] = React.useState('');
  const [extra, setExtra] = React.useState('');
  // 场景裂变专属字段
  const [fissionScenes, setFissionScenes] = React.useState('温馨客厅桌面\n现代简约卧室\n阳光阳台休闲角');
  const [fissionAudience, setFissionAudience] = React.useState('');

  const [ratio, setRatio] = React.useState('1:1');
  const [size, setSize] = React.useState('1024x1024');
  const [visionModel, setVisionModel] = React.useState(DEFAULT_VISION_MODEL);
  const [fastPlan, setFastPlan] = React.useState(false);
  const [plans, setPlans] = React.useState<SuitePlanItem[]>([]);
  const [activePlanId, setActivePlanId] = React.useState<string | null>(null);
  const [savedProductImgs, setSavedProductImgs] = React.useState<string[]>([]);
  const [usingSavedPlan, setUsingSavedPlan] = React.useState(false);
  const [planHistory, setPlanHistory] = React.useState<SavedPlanRecord[]>([]);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [generatingIds, setGeneratingIds] = React.useState<string[]>([]);
  const [submittedIds, setSubmittedIds] = React.useState<string[]>([]);
  const [planStartedAt, setPlanStartedAt] = React.useState<number | null>(null);
  const [planElapsed, setPlanElapsed] = React.useState(0);
  const [statusMsg, setStatusMsg] = React.useState('');

  React.useEffect(() => {
    if (!planStartedAt) {
      setPlanElapsed(0);
      return;
    }
    setPlanElapsed(0);
    const id = window.setInterval(() => {
      setPlanElapsed(Math.max(0, Math.floor((Date.now() - planStartedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [planStartedAt]);

  React.useEffect(() => {
    setPlans([]);
    setActivePlanId(null);
    setSavedProductImgs([]);
    setUsingSavedPlan(false);
    setModalOpen(false);
    setStatusMsg('');
    setPlanCount(mode === 'detail_set' ? 5 : 7);
    if (mode === 'detail_set' || mode === 'material_set') {
      void listPlanHistory(mode).then(setPlanHistory);
    } else {
      setPlanHistory([]);
    }
  }, [mode]);

  const modalProductImages = React.useMemo(
    () => (usingSavedPlan && savedProductImgs.length ? savedProductImgs : productImgs.length ? productImgs : savedProductImgs),
    [usingSavedPlan, productImgs, savedProductImgs],
  );

  const persistCurrentPlan = React.useCallback(
    async (id: string, nextPlans: SuitePlanItem[], prodImgs: string[]) => {
      if ((mode !== 'detail_set' && mode !== 'material_set') || !nextPlans.length) return;
      const firstLine = productInfo.trim().split(/\r?\n/)[0]?.slice(0, 22);
      const fallback = mode === 'detail_set' ? `详情套图（${nextPlans.length} 屏）` : `素材套图（${nextPlans.length} 张）`;
      const title = firstLine || brandName.trim() || fallback;
      const updated = await savePlanHistory({
        id,
        scope: mode,
        title,
        createdAt: Date.now(),
        productImages: prodImgs,
        plans: nextPlans,
        ratio,
        size,
        perPlanCount: 1,
      });
      setPlanHistory(updated);
    },
    [mode, productInfo, brandName, ratio, size],
  );

  const addTo = async (
    files: FileList | null,
    current: string[],
    max: number,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    if (!files?.length) return;
    const picked = Array.from(files).slice(0, Math.max(0, max - current.length));
    if (!picked.length) return;
    const encoded = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setter((prev) => [...prev, ...encoded].slice(0, max));
  };

  const args = Array.isArray(modelArgs) && modelArgs.length ? modelArgs : null;
  const allowedRatios = React.useMemo(() => {
    const list = Array.isArray(ratioOptions) ? ratioOptions.filter((r) => RATIOS.includes(r)) : [];
    return list.length ? list : RATIOS;
  }, [ratioOptions]);
  const supportsSize = !args || args.includes('resolution') || args.includes('size');
  const supportsRatio = !args || args.includes('aspect_ratio');

  /** 第一步（详情套图 / 素材套图）：免费构思整套方案 → 弹宽屏编辑弹窗 */
  const generateSuitePlan = async () => {
    if (running || mode === 'fission') return;
    if (!productImgs.length) return notify('请先上传商品原图');
    const safeCount = Math.max(1, Math.min(20, planCount || (mode === 'detail_set' ? 5 : 7)));
    setRunning(true);
    setPlanStartedAt(Date.now());
    setStatusMsg(mode === 'detail_set' ? `正在规划 ${safeCount} 屏完整详情页方案…` : `正在规划 ${safeCount} 张全套电商素材方案…`);
    try {
      const compactImgs = await Promise.all(productImgs.slice(0, 6).map((u) => shrinkForVision(u)));
      const marketDirective = buildMarketDirective(targetMarket);
      const instruction = buildSuitePlannerInstruction({
        mode,
        productInfo,
        planCount: safeCount,
        nation: mode === 'detail_set' ? nation : undefined,
        platform: mode === 'detail_set' ? platform : undefined,
        brandName,
        extra,
        marketDirective,
        ratio,
      });
      const res = await fetch('/api/reverse', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          images: compactImgs,
          instructionTemplate: instruction,
          systemPrompt: buildSuiteSystemPrompt(mode, safeCount),
          model: visionModel,
          fastMode: fastPlan,
        }),
      });
      const data = (await res.json().catch(() => null)) as { prompt?: string; error?: string } | null;
      if (!res.ok) throw new Error(data?.error || `规划方案失败（HTTP ${res.status}）`);
      const parsed = parseSuitePlanJson(data?.prompt || '', ratio, mode);
      if (!parsed.length) throw new Error('未能解析出有效方案，请重试');
      const recId = `${mode}-rec-${Date.now()}`;
      setPlans(parsed);
      setSubmittedIds([]);
      setActivePlanId(recId);
      setSavedProductImgs(productImgs);
      setUsingSavedPlan(false);
      void persistCurrentPlan(recId, parsed, productImgs);
      setStatusMsg(`已生成 ${parsed.length} 条方案并存入历史，可在弹窗中审核编辑后一键出图。`);
      setModalOpen(true);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setStatusMsg(msg);
      notify(msg);
    } finally {
      setPlanStartedAt(null);
      setRunning(false);
    }
  };

  /** 执行单条套图方案（批量出图与失败卡片单张「重试」共用） */
  const executeSuitePlan = async (plan: SuitePlanItem, pendingId: string): Promise<boolean> => {
    const modName = mode === 'detail_set' ? 'detailed_set_pictures' : 'commerce_pictures';
    const modeTag = mode === 'detail_set' ? '详情套图' : '素材套图';
    const marketGuard = buildMarketDirective(targetMarket);
    const mergedExtra = [extra.trim(), marketGuard].filter(Boolean).join('；');
    const finalPrompt = assembleFinalSuitePrompt({
      productInfo,
      nation: mode === 'detail_set' ? nation : undefined,
      platform: mode === 'detail_set' ? platform : undefined,
      extra: mergedExtra,
      planPrompt: plan.prompt,
      brandName,
    });
    const refs = plan.needProduct
      ? (plan.selectedGoods.length ? plan.selectedGoods : modalProductImages.slice(0, 3))
      : [];
    try {
      const made = await submitImage({
        module: modName,
        model,
        prompt: finalPrompt,
        ratio: plan.ratio || ratio,
        size,
        references: refs,
      });
      const urls = made.map((m) => m.url).filter(Boolean);
      if (!urls.length) throw new Error('上游未返回图片');
      onPendingDone?.(pendingId);
      onGenerated(urls, finalPrompt, refs.length ? refs : modalProductImages.slice(0, 3), modeTag);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify(`「${plan.type}」出图失败：${msg}`);
      if (onPendingFail) {
        onPendingFail({
          id: pendingId,
          error: msg,
          prompt: finalPrompt,
          onRetry: () => { void executeSuitePlan(plan, pendingId); },
        });
      } else {
        onPendingDone?.(pendingId);
      }
      return false;
    }
  };

  /** 第二步（详情套图 / 素材套图）：按审核后勾选的方案批量并发出图 */
  const runSuitePlans = async (selectedIds?: string[]) => {
    const idSet = selectedIds ? new Set(selectedIds) : null;
    const valid = plans.filter((p) => p.prompt.trim() && !generatingIds.includes(p.id) && (!idSet || idSet.has(p.id)));
    if (!valid.length) return notify('请先勾选至少 1 条已就绪的方案');
    if (!model) return notify('请先选择出图模型');
    setModalOpen(false);
    setRunning(true);
    setStatusMsg(`正在批量出图（0/${valid.length}）…`);

    let done = 0;
    let okCount = 0;
    const stamp = Date.now();
    const entries = valid.map((plan, idx) => ({
      plan,
      pendingId: `${mode}-pending-${plan.id}-${stamp}-${idx}`,
    }));
    for (let i = entries.length - 1; i >= 0; i -= 1) {
      onPending?.({ id: entries[i].pendingId, name: entries[i].plan.type });
    }
    let cursor = 0;
    const workers = Math.min(5, entries.length);
    const runWorker = async () => {
      for (;;) {
        const idx = cursor++;
        if (idx >= entries.length) return;
        const { plan, pendingId } = entries[idx];
        setGeneratingIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
        setSubmittedIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
        try {
          const ok = await executeSuitePlan(plan, pendingId);
          if (ok) okCount += 1;
        } finally {
          setGeneratingIds((prev) => prev.filter((id) => id !== plan.id));
        }
        done += 1;
        setStatusMsg(`已完成 ${done}/${valid.length} 张`);
      }
    };
    await Promise.all(Array.from({ length: workers }, () => runWorker()));
    setRunning(false);
    const failCount = valid.length - okCount;
    setStatusMsg(
      failCount > 0
        ? `套图出图完成：成功 ${okCount}/${valid.length} 张（${failCount} 张失败，可在画布卡片直接点「重试生成」）`
        : `套图出图完成（共 ${valid.length} 张）`,
    );
  };

  /** 在弹窗内单条直接出图（不关闭弹窗） */
  const runSingleSuiteFromModal = (planId: string) => {
    const plan = plans.find((p) => p.id === planId);
    if (!plan || !plan.prompt.trim() || generatingIds.includes(planId)) return;
    if (!model) return notify('请先选择出图模型');
    const pendingId = `${mode}-pending-${plan.id}-${Date.now()}`;
    onPending?.({ id: pendingId, name: plan.type });
    notify(`已提交「${plan.type}」到画布出图，可继续查看其他方案`);
    setGeneratingIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
    setSubmittedIds((prev) => (prev.includes(plan.id) ? prev : [...prev, plan.id]));
    void executeSuitePlan(plan, pendingId).finally(() => {
      setGeneratingIds((prev) => prev.filter((id) => id !== plan.id));
    });
  };

  /** 执行单条场景裂变（批量裂变与失败卡片单张「重试」共用） */
  const executeFissionScene = async (scene: string, pendingId: string): Promise<boolean> => {
    const marketGuard = buildMarketDirective(targetMarket);
    const mergedExtra = [extra.trim(), marketGuard].filter(Boolean).join('；');
    const prompt = buildFissionPrompt({
      productInfo,
      scene,
      audience: fissionAudience,
      extra: mergedExtra,
      brandName,
      ratio,
    });
    try {
      const made = await submitImage({
        module: 'fission_set_pictures',
        model,
        prompt,
        ratio,
        size,
        references: productImgs.slice(0, 3),
      });
      const urls = made.map((m) => m.url).filter(Boolean);
      if (!urls.length) throw new Error('上游未返回图片');
      onPendingDone?.(pendingId);
      onGenerated(urls, prompt, productImgs.slice(0, 3), '场景裂变');
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      notify(`「${scene}」裂变失败：${msg}`);
      if (onPendingFail) {
        onPendingFail({
          id: pendingId,
          error: msg,
          prompt,
          onRetry: () => { void executeFissionScene(scene, pendingId); },
        });
      } else {
        onPendingDone?.(pendingId);
      }
      return false;
    }
  };

  /** 场景裂变（单段直出：按行拆出每个目标场景同时并发生成） */
  const runFission = async () => {
    if (running) return;
    if (!productImgs.length) return notify('请先上传商品原图');
    if (!model) return notify('请先选择出图模型');
    const sceneLines = fissionScenes
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!sceneLines.length) return notify('请至少填写 1 个目标场景（每行一个场景）');

    setRunning(true);
    setStatusMsg(`正在同时并发裂变 ${sceneLines.length} 个场景…`);
    let done = 0;
    let okCount = 0;
    const stamp = Date.now();
    const jobs = sceneLines.map((scene, i) => ({
      scene,
      pendingId: `fission-${stamp}-${i}`,
    }));
    for (let i = jobs.length - 1; i >= 0; i -= 1) {
      onPending?.({ id: jobs[i].pendingId, name: `裂变 · ${jobs[i].scene.slice(0, 12)}` });
    }
    await Promise.all(
      jobs.map(async ({ scene, pendingId }) => {
        const ok = await executeFissionScene(scene, pendingId);
        if (ok) okCount += 1;
        done += 1;
        setStatusMsg(`已完成 ${done}/${sceneLines.length} 个场景`);
      }),
    );
    const failCount = sceneLines.length - okCount;
    if (failCount > 0) {
      setStatusMsg(`场景裂变完成：成功 ${okCount}/${sceneLines.length} 个（${failCount} 个失败，可在卡片上直接重试）`);
    }
    setRunning(false);
  };

  const titleLabel = mode === 'detail_set' ? '详情套图' : mode === 'material_set' ? '素材套图' : '场景裂变';
  const fissionCount = fissionScenes.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).length;

  return (
    <>
      <Section title="模型">
        <Dropdown
          triggerClassName="mp-trigger"
          value={model}
          ariaLabel="模型"
          options={models.map((m) => ({ value: m.displayName || m.id, label: m.displayName || m.id }))}
          onChange={onModel}
        />
      </Section>

      <Section title="目标市场 / 模特风格">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
          {([
            { id: 'us' as const, label: '美国 / 欧美', sub: '欧美模特·英文' },
            { id: 'cn' as const, label: '国内 / 亚洲', sub: '亚洲模特·中文' },
            { id: 'auto' as const, label: '跟随原图', sub: '不限地区' },
          ]).map((opt) => {
            const active = targetMarket === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTargetMarket(opt.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 2,
                  padding: '6px 4px',
                  borderRadius: 8,
                  border: active ? '1px solid color-mix(in srgb, var(--accent-pink, #ff58ae) 65%, var(--border))' : '1px solid var(--border)',
                  background: active ? 'color-mix(in srgb, var(--accent-pink, #ff58ae) 14%, var(--bg-secondary))' : 'var(--bg-secondary)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: 11.5, fontWeight: active ? 600 : 500 }}>{opt.label}</span>
                <span style={{ fontSize: 10, opacity: 0.72 }}>{opt.sub}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <section className="generate-control-section">
        <div className="generate-section-row">
          <span className="generate-control-label">
            <span className="ec-req-star" aria-hidden="true">*</span>
            商品主参考图
          </span>
          <span className="generate-reference-meta" style={{ gap: 6 }}>
            <KeepRefsPill keep={suiteKeep.keep} onToggle={suiteKeep.toggle} />
            <span className="generate-reference-count">{mainImgs.length}/1</span>
          </span>
        </div>
        <TiltRefDock
          images={mainImgs}
          max={1}
          enablePaste
          altPrefix="商品主参考图"
          onAdd={(f) => void addTo(f, mainImgs, 1, setMainImgs)}
          onRemove={(i) => setMainImgs((prev) => prev.filter((_, k) => k !== i))}
          onClear={() => setMainImgs([])}
        />
        <div className="ec-upload-subhint">1 张商品白底图供 AI 主要参考</div>
      </section>

      <section className="generate-control-section">
        <div className="generate-section-row">
          <span className="generate-control-label">商品辅助参考图</span>
          <span className="generate-reference-meta" style={{ gap: 6 }}>
            <span className="generate-reference-count">{assistImgs.length}/5</span>
          </span>
        </div>
        <TiltRefDock
          images={assistImgs}
          max={5}
          altPrefix="商品辅助参考图"
          onAdd={(f) => void addTo(f, assistImgs, 5, setAssistImgs)}
          onRemove={(i) => setAssistImgs((prev) => prev.filter((_, k) => k !== i))}
          onClear={() => setAssistImgs([])}
        />
        <div className="ec-upload-subhint">2–5 张其他角度的商品白底图辅助 AI 强化理解</div>
      </section>

      <section className="generate-control-section">
        <div className="generate-section-row">
          <span className="generate-control-label">
            <span className="ec-req-star" aria-hidden="true">*</span>
            商品基础信息（输入生图更精准）
          </span>
        </div>
        <textarea
          className="ec-textarea"
          style={{ minHeight: 62 }}
          value={productInfo}
          placeholder={'商品名称：\n长宽高(cm)：'}
          onChange={(e) => setProductInfo(e.target.value)}
        />
        {mode === 'detail_set' ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
            <div>
              <label className="ec-label">目标国家</label>
              <Dropdown value={nation} options={NATIONS.map((n) => ({ value: n, label: n }))} onChange={setNation} />
            </div>
            <div>
              <label className="ec-label">电商平台</label>
              <Dropdown value={platform} options={PLATFORMS.map((p) => ({ value: p, label: p }))} onChange={setPlatform} />
            </div>
          </div>
        ) : null}
        {mode === 'fission' ? (
          <>
            <label className="ec-label" style={{ marginTop: 8 }}>裂变场景列表（每行 1 个场景）</label>
            <textarea
              className="ec-textarea"
              style={{ minHeight: 76 }}
              value={fissionScenes}
              placeholder="每行写一个想裂变的场景，例如：&#10;温馨客厅木质桌面&#10;现代极简卧室床头&#10;户外露营野餐布上"
              onChange={(e) => setFissionScenes(e.target.value)}
            />
          </>
        ) : null}
      </section>

      <section className="generate-control-section" style={{ gap: 0 }}>
        {mode === 'fission' ? (
          <FoldField label="目标人群" filled={Boolean(fissionAudience.trim())}>
            <input
              className="ec-input"
              value={fissionAudience}
              placeholder="如：25–35 岁都市白领 / 宝妈家庭用户"
              onChange={(e) => setFissionAudience(e.target.value)}
            />
          </FoldField>
        ) : null}
        <FoldField label="生成要求" filled={Boolean(extra.trim())}>
          <textarea
            className="ec-textarea"
            style={{ minHeight: 54 }}
            value={extra}
            placeholder="如：整体暖色调、文案用英文、不要人物"
            onChange={(e) => setExtra(e.target.value)}
          />
        </FoldField>
        <FoldField label="品牌名" filled={Boolean(brandName.trim())}>
          <input
            className="ec-input"
            value={brandName}
            placeholder="填写后自动在负空间加入协调品牌角标"
            onChange={(e) => setBrandName(e.target.value)}
          />
        </FoldField>
        {mode !== 'fission' ? (
          <>
            <FoldField label="策划模型" filled={visionModel !== VISION_MODELS[0].value}>
              <Dropdown
                triggerClassName="mp-trigger"
                value={visionModel}
                ariaLabel="策划模型"
                options={VISION_MODELS}
                onChange={setVisionModel}
              />
            </FoldField>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>构思模式</span>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                <button
                  type="button"
                  className="ec-ghost"
                  onClick={() => setFastPlan(false)}
                  title="原版深度思考构思（默认，细节更充分）"
                  style={{
                    height: 26,
                    padding: '0 10px',
                    fontSize: 11.5,
                    fontWeight: !fastPlan ? 600 : 400,
                    borderColor: !fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 60%, var(--border))' : undefined,
                    background: !fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)' : undefined,
                    color: !fastPlan ? 'var(--accent-pink, #ff2f92)' : undefined,
                  }}
                >
                  深度构思
                </button>
                <button
                  type="button"
                  className="ec-ghost"
                  onClick={() => setFastPlan(true)}
                  title="关闭豆包长思考链，速度更快，可自行对比效果"
                  style={{
                    height: 26,
                    padding: '0 10px',
                    fontSize: 11.5,
                    fontWeight: fastPlan ? 600 : 400,
                    borderColor: fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 60%, var(--border))' : undefined,
                    background: fastPlan ? 'color-mix(in srgb, var(--accent-pink, #ff2f92) 12%, transparent)' : undefined,
                    color: fastPlan ? 'var(--accent-pink, #ff2f92)' : undefined,
                  }}
                >
                  极速构思
                </button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {mode !== 'fission' ? (
        <PlanHistorySection
          records={planHistory}
          activeId={activePlanId}
          onOpen={(rec) => {
            setPlans(rec.plans);
            setActivePlanId(rec.id);
            setSavedProductImgs(rec.productImages || []);
            setUsingSavedPlan(true);
            if (rec.ratio) setRatio(rec.ratio);
            if (rec.size) setSize(rec.size);
            setModalOpen(true);
          }}
          onDelete={(id) => {
            if (mode === 'detail_set' || mode === 'material_set') {
              void deletePlanHistory(id, mode).then(setPlanHistory);
            }
            if (activePlanId === id) setActivePlanId(null);
          }}
        />
      ) : null}

      <div className="ec-footer-dock">
        {(supportsRatio || supportsSize || mode !== 'fission') ? (
          <div className="ec-seg-params">
            {mode !== 'fission' ? (
              <Dropdown
                triggerClassName="ec-seg-cell"
                triggerLabel={`${planCount} 张`}
                hideChevron
                value={String(planCount)}
                ariaLabel="生成张数"
                options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20].map((n) => ({
                  value: String(n),
                  label: `${n} 张`,
                }))}
                onChange={(v) => setPlanCount(Math.max(1, Math.min(20, Number(v) || 5)))}
              />
            ) : null}
            {supportsRatio ? (
              <Dropdown
                triggerClassName="ec-seg-cell"
                icon={PARAM_ICON_RATIO}
                triggerLabel={ratio}
                hideChevron
                value={ratio}
                ariaLabel="比例"
                options={allowedRatios.map((r) => ({ value: r, label: r }))}
                onChange={setRatio}
              />
            ) : null}
            {supportsSize ? (
              <Dropdown
                triggerClassName="ec-seg-cell"
                icon={PARAM_ICON_RES}
                triggerLabel={SIZES.find((s) => s.v === size)?.label || '1K'}
                hideChevron
                value={size}
                ariaLabel="清晰度"
                options={SIZES.map((s) => ({ value: s.v, label: s.label }))}
                onChange={setSize}
              />
            ) : null}
          </div>
        ) : null}
        {planStartedAt ? (
          <div className="wp-plan-progress" role="status" aria-live="polite">
            <div className="wp-plan-progress-head">
              <span>{statusMsg || '正在构思套图方案…'}</span>
              <em>{planElapsed}s</em>
            </div>
            <div className="wp-plan-progress-track">
              <div className="wp-plan-progress-fill" style={{ width: `${Math.min(92, 15 + planElapsed * 4)}%` }} />
            </div>
          </div>
        ) : statusMsg ? (
          <div className="ec-card-hint" style={{ marginTop: 0 }}>{statusMsg}</div>
        ) : null}
        {mode === 'fission' ? (
          <button
            type="button"
            className="generate-submit-button"
            disabled={running || !productImgs.length || fissionCount === 0}
            onClick={runFission}
          >
            {running ? '裂变出图中…' : `场景裂变 · 生成 ${fissionCount} 张`}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="generate-submit-button"
              disabled={running || !productImgs.length}
              onClick={generateSuitePlan}
            >
              {running
                ? `构思方案中（${planElapsed}s）…`
                : mode === 'detail_set'
                  ? `构思详情套图方案 · 免费（${planCount} 张）`
                  : `构思素材套图方案 · 免费（${planCount} 张）`}
            </button>
            {plans.length > 0 ? (
              <button
                type="button"
                className="ec-plan-open-btn"
                onClick={() => setModalOpen(true)}
              >
                <span>打开方案编辑弹窗（{plans.length} 条）</span>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" x2="21" y1="14" y2="3" />
                </svg>
              </button>
            ) : null}
          </>
        )}
      </div>

      {mode !== 'fission' ? (
        <PlanEditorModal
          open={modalOpen}
          title={`编辑方案 · ${titleLabel}`}
          productImages={modalProductImages}
          plans={plans}
          perPlanCount={1}
          running={generatingIds.length > 0}
          generatingIds={generatingIds}
          submittedIds={submittedIds}
          onChangePlan={(id, patch) => {
            setPlans((prev) => {
              const next = prev.map((p) => (p.id === id ? { ...p, ...patch } : p));
              if (activePlanId) void persistCurrentPlan(activePlanId, next, modalProductImages);
              return next;
            });
          }}
          onDeletePlan={(id) => {
            setPlans((prev) => {
              const next = prev.filter((p) => p.id !== id);
              if (activePlanId) void persistCurrentPlan(activePlanId, next, modalProductImages);
              return next;
            });
          }}
          onClose={() => setModalOpen(false)}
          onConfirm={() => void runSuitePlans()}
          onConfirmSelected={(ids) => void runSuitePlans(ids)}
          onRunSingle={runSingleSuiteFromModal}
        />
      ) : null}
    </>
  );
}
