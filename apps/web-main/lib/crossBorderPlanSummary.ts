export type CrossBorderPlanStatus = 'draft' | 'running' | 'done' | 'error';
export type CrossBorderPlanBannerTone = 'info' | 'success' | 'warning' | 'error';

export type CrossBorderPlanGenerationSummary = {
  successCount: number;
  failureCount: number;
  tone: CrossBorderPlanBannerTone;
  runningMessage: string;
  statusMessage: string;
};

export function summarizeCrossBorderPlanGeneration(
  statuses: CrossBorderPlanStatus[]
): CrossBorderPlanGenerationSummary {
  const successCount = statuses.filter((status) => status === 'done').length;
  const failureCount = statuses.filter((status) => status === 'error').length;

  if (successCount === 0 && failureCount === 0) {
    return {
      successCount,
      failureCount,
      tone: 'info',
      runningMessage: '正在生成方案，请稍候...',
      statusMessage: '跨境方案生成中。',
    };
  }

  if (failureCount === 0) {
    return {
      successCount,
      failureCount,
      tone: 'success',
      runningMessage: `方案已生成：成功 ${successCount}，失败 0。请检查是否符合要求。`,
      statusMessage: `跨境方案生成完成：成功 ${successCount}，失败 0。`,
    };
  }

  if (successCount === 0) {
    return {
      successCount,
      failureCount,
      tone: 'error',
      runningMessage: `方案生成失败：成功 0，失败 ${failureCount}。请检查错误后重试。`,
      statusMessage: `跨境方案生成失败：成功 0，失败 ${failureCount}。`,
    };
  }

  return {
    successCount,
    failureCount,
    tone: 'warning',
    runningMessage: `方案生成完成：成功 ${successCount}，失败 ${failureCount}。请检查失败方案。`,
    statusMessage: `跨境方案生成部分失败：成功 ${successCount}，失败 ${failureCount}。`,
  };
}
