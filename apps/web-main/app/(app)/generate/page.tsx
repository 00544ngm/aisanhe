import { cookies } from 'next/headers';
import { backendGet } from '@/lib/server-data';
import { GenerateVideoContent } from '@/components/pages/GenerateVideoContent';
import { FailedTileEffect } from '@/components/pages/FailedTileEffect';
import { GenerateFlow } from '@/components/pages/GenerateFlow';
import { GenerateControls } from '@/components/pages/GenerateControls';
import { GenerateHistoryActions } from '@/components/pages/GenerateHistoryActions';
import { GenerateImageContent } from '@/components/pages/GenerateImageContent';
import { GenerateAudioContent } from '@/components/pages/GenerateAudioContent';
import { ReferenceUploads } from '@/components/pages/ReferenceUploads';
import { PromptUploads } from '@/components/pages/PromptUploads';
import { GeneratePromptTools } from '@/components/pages/GeneratePromptTools';
import { ProjectSelector } from '@/components/pages/ProjectSelector';

/**
 * /generate?type=video|image|audio
 *
 * 线上是同一个创作器随 `type` 整体换布局（video: 参考图片 / 参考视频·音频 +
 * 画幅·时长·分辨率 + 单次·无限；image: 参考图片 0/4 + 1:1；audio: 模型 ElevenLabs 音效）。
 * 三个变体各自来自线上捕获：recon/dom_raw/generate_video.html · generate_image.html · generate_audio.html
 *
 * **数据来源**：服务端取真实模型目录（`/api/generate/models`，35 个）交给 `GenerateFlow`，
 * 由它按当前媒体 tab 选模型、拼必填参数、提交到 `/api/generate` 并轮询结果。
 */
export const dynamic = 'force-dynamic';

export default async function GeneratePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; tool?: string; intent?: string; prompt?: string }>;
}) {
  const { type, tool, intent, prompt } = await searchParams;
  const jar = (await cookies()).toString();
  const catalog = await backendGet<{ models: any[] }>('/api/generate/models', jar);
  const models = catalog?.models ?? [];
  // 工具栏上的「我的作品 / 我的模板 / 到期图片」计数：按当前账号实时统计，
  // 之前是抄线上 DOM 的假数字（1081 / 28 / 3899），任何账号都一样。
  const mediaType = type === 'image' || type === 'audio' ? type : 'video';
  const counts = (await backendGet<{ works: number; templates: number; expired: number }>(
    `/api/user/counts?type=${mediaType}`, jar)) ?? { works: 0, templates: 0, expired: 0 };

  // 三个变体共用同一个交互层：它会按当前媒体 tab 选对应类型的模型
  if (type === 'image') {
    return (
      <>
        <GenerateImageContent counts={counts} />
        <GenerateFlow models={models} tool={tool} intent={intent} prompt={prompt} />
        <GenerateControls models={models} tool={tool} intent={intent} />
        <GenerateHistoryActions />
        <ProjectSelector />
        <ReferenceUploads />
        <PromptUploads />
      <GeneratePromptTools />
      </>
    );
  }
  if (type === 'audio') {
    return (
      <>
        <GenerateAudioContent counts={counts} />
        <GenerateFlow models={models} tool={tool} intent={intent} prompt={prompt} />
        <GenerateControls models={models} tool={tool} intent={intent} />
        <GenerateHistoryActions />
        <ProjectSelector />
        <ReferenceUploads />
        <PromptUploads />
      <GeneratePromptTools />
      </>
    );
  }
  return (
    <>
      <GenerateVideoContent counts={counts} />
      <FailedTileEffect />
      <GenerateFlow models={models} tool={tool} intent={intent} prompt={prompt} />
      <GenerateControls models={models} tool={tool} intent={intent} />
        <GenerateHistoryActions />
      <ProjectSelector />
        <ReferenceUploads />
        <PromptUploads />
      <GeneratePromptTools />
    </>
  );
}
