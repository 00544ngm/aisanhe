'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { fileToDataUrl, submitImage, urlToDataUrl, type GenImage } from './api';
import { LightboxModal } from './LightboxModal';
import { loadAllModeLabels, loadSourceRefs, normalizeSourceKey, saveSourceRefs } from './sourceRefStore';
import { showToast } from '@/components/app/Toast';

type Props = {
  tile: GenImage;
  onClose: () => void;
  onReuse?: (tile: GenImage, withImage?: boolean) => void;
  onNewImage?: (newTile: GenImage) => void;
};

/**
 * 通用图片大图弹窗（供 /generate 图像生成、/assets 我的资产、历史作品网格复用）：
 * 自动拉取 7 天持久化原图对比记录，内置零遮挡顶栏、同步放大镜、当场双图圈换局部修改（含 Ctrl+Z）与一键白底主图。
 */
export function UniversalImageLightbox({ tile, onClose, onReuse, onNewImage }: Props) {
  const [activeTile, setActiveTile] = React.useState<GenImage>(tile);
  const [resolvedRefs, setResolvedRefs] = React.useState<string[]>(() =>
    Array.isArray(tile.sourceRefs) ? tile.sourceRefs.filter(Boolean) : [],
  );
  const [modeLabel, setModeLabel] = React.useState<string>(tile.modeLabel || '');
  const [whitebgBusy, setWhitebgBusy] = React.useState(false);

  React.useEffect(() => {
    setActiveTile(tile);
    const inlineRefs = Array.isArray(tile.sourceRefs) ? tile.sourceRefs.filter(Boolean) : [];
    setResolvedRefs(inlineRefs);
    setModeLabel(tile.modeLabel || '');
  }, [tile]);

  React.useEffect(() => {
    if (!activeTile.url) return;
    let alive = true;
    if (!resolvedRefs.length) {
      void loadSourceRefs(activeTile.url).then((saved) => {
        if (alive && saved.length) setResolvedRefs(saved);
      });
    }
    if (!modeLabel) {
      void loadAllModeLabels().then((m) => {
        const key = normalizeSourceKey(activeTile.url);
        if (alive && key && m[key]) setModeLabel(m[key]);
      });
    }
    return () => {
      alive = false;
    };
  }, [activeTile.url, resolvedRefs.length, modeLabel]);

  const addLocalRefs = async (files: FileList | null) => {
    if (!files?.length || !activeTile.url) return;
    const picked = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 4);
    if (!picked.length) return;
    const urls = await Promise.all(picked.map((f) => fileToDataUrl(f)));
    setResolvedRefs((prev) => {
      const next = Array.from(new Set([...urls, ...prev])).slice(0, 6);
      void saveSourceRefs(activeTile.url, next, modeLabel || undefined);
      return next;
    });
  };

  const runWhitebgHero = async (srcTile: GenImage) => {
    if (whitebgBusy || !srcTile.url) return;
    const chosenModel = srcTile.model || 'toapis_nano_banana_3';
    setWhitebgBusy(true);
    showToast('正在一键生成纯白底主图…');
    try {
      const dataUrl = /^data:image\//i.test(srcTile.url) ? srcTile.url : await urlToDataUrl(srcTile.url);
      const heroPrompt =
        '电商合规纯白底主图：保持参考图中核心商品主体的外形、结构、比例、颜色、材质、Logo、包装文字与细节 100% 完全不变；彻底移除原有场景背景、人物、文字水印与无关道具，仅替换为纯白 #FFFFFF 纯色背景；商品正面微侧居中摆放，占画面约 80%~85%，柔和棚拍光，保留自然细腻的底部接触阴影，去除环境杂乱投影与倒影，边缘干净锐利，无文字、无水印、无边框。';
      const results = await submitImage({
        module: 'whitebg',
        model: chosenModel,
        prompt: heroPrompt,
        ratio: '1:1',
        size: '1024x1024',
        quality: 'high',
        references: [dataUrl],
      });
      const first = results.find((r) => r.url);
      if (!first?.url) throw new Error('模型未返回白底主图');
      const nextRefs = [srcTile.url];
      void saveSourceRefs(first.url, nextRefs, '一键白底主图');
      const made: GenImage = {
        ...first,
        kind: 'image',
        status: 'done',
        prompt: heroPrompt,
        model: chosenModel,
        sourceRefs: nextRefs,
        modeLabel: '一键白底主图',
        createdAt: new Date().toISOString(),
      };
      setActiveTile(made);
      setResolvedRefs(nextRefs);
      setModeLabel('一键白底主图');
      onNewImage?.(made);
      showToast('一键白底主图已生成');
    } catch (e) {
      showToast(`一键白底主图失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setWhitebgBusy(false);
    }
  };

  const node = (
    <LightboxModal
      tile={activeTile}
      modeLabel={modeLabel}
      activeModel={activeTile.model || 'toapis_nano_banana_3'}
      resolvedRefs={resolvedRefs}
      onClose={onClose}
      onReuse={(t, withImage) => {
        if (onReuse) {
          onReuse(t, withImage);
        } else if (t.prompt) {
          void navigator.clipboard?.writeText(t.prompt).then(() => showToast('已复制提示词')).catch(() => {});
        }
      }}
      onDownload={(t) => {
        const a = document.createElement('a');
        a.href = t.url;
        a.download = `${t.id || 'sanhe'}.jpg`;
        a.target = '_blank';
        a.rel = 'noreferrer';
        a.click();
      }}
      onQuickAction={async (t, act) => {
        if (act === 'whitebgHero') {
          await runWhitebgHero(t);
        }
      }}
      onAddLocalRefs={addLocalRefs}
      showEcommerceTools={false}
      keepOpenOnWhitebg
      onInlineEdited={(newTile) => {
        setActiveTile(newTile);
        if (newTile.sourceRefs?.length) setResolvedRefs(newTile.sourceRefs);
        setModeLabel(newTile.modeLabel || '当场局部修改');
        onNewImage?.(newTile);
        showToast('局部替换完成，已切换至新图');
      }}
    />
  );

  if (typeof document === 'undefined') return node;
  return createPortal(node, document.body);
}
