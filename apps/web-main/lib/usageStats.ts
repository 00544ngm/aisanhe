export type UsageStatLog = {
  username?: string | null;
  action?: string | null;
  model?: string | null;
  image_count?: number | null;
  failure_count?: number | null;
  attempt_count?: number | null;
  api_group_name?: string | null;
  metadata?: any;
};

export type CostMode = 'none' | 'success_images' | 'attempted_images' | 'requests' | 'upstream_attempts';

export const costModeOptions: Array<{ value: CostMode; label: string; hint: string }> = [
  { value: 'none', label: '不核算成本', hint: '只看成功率' },
  { value: 'success_images', label: '按成功张数', hint: '适合按成图收费的模型' },
  { value: 'attempted_images', label: '按提交张数', hint: '成功 + 失败一起作为计费基数' },
  { value: 'requests', label: '按出图次数', hint: '每次点击生图算 1 次' },
  { value: 'upstream_attempts', label: '按上游请求', hint: '把重试次数也纳入计费基数' },
];

export type ModelUsageStat = {
  model: string;
  actions: string[];
  employees: string[];
  groups: string[];
  runs: number;
  attempts: number;
  success: number;
  failed: number;
  total: number;
  rate: number;
};

export function usageActionLabel(action?: string | null) {
  const key = String(action || '').trim();
  const map: Record<string, string> = {
    image_to_image: '图生图',
    image: '图生图',
    batch: '批量定向',
    edit: '局部修改',
    cross_border: '模仿套图',
    reverse_prompt: '反推指令',
    video_generation: '视频生成',
  };
  return map[key] || key || '-';
}

export function getUsageFailureCount(log: Pick<UsageStatLog, 'metadata' | 'failure_count'>) {
  const summaryCount = Number(log.failure_count || 0);
  if (Number.isFinite(summaryCount) && summaryCount > 0) return Math.floor(summaryCount);
  const errors = log.metadata?.errors;
  return Array.isArray(errors) ? errors.length : 0;
}

export function successRate(success: number, failed: number) {
  const total = success + failed;
  return total > 0 ? Math.round((success / total) * 100) : 0;
}

export function getCostBasisValue(stat: Pick<ModelUsageStat, 'success' | 'failed' | 'runs' | 'attempts'>, mode: CostMode) {
  if (mode === 'success_images') return stat.success;
  if (mode === 'attempted_images') return stat.success + stat.failed;
  if (mode === 'requests') return stat.runs;
  if (mode === 'upstream_attempts') return stat.attempts;
  return null;
}

export function buildModelUsageStats(logs: UsageStatLog[], options: { excludeActions?: string[] } = {}) {
  const excluded = new Set(options.excludeActions || []);
  const map = new Map<string, {
    actions: Set<string>;
    employees: Set<string>;
    groups: Set<string>;
    runs: number;
    attempts: number;
    success: number;
    failed: number;
  }>();

  logs.forEach((log) => {
    const action = String(log.action || '').trim();
    if (excluded.has(action)) return;

    const model = String(log.model || '').trim() || '未记录模型';
    const cur = map.get(model) || {
      actions: new Set<string>(),
      employees: new Set<string>(),
      groups: new Set<string>(),
      runs: 0,
      attempts: 0,
      success: 0,
      failed: 0,
    };

    cur.runs += 1;
    cur.attempts += Number(log.attempt_count || log.metadata?.attempts || 1);
    cur.success += Number(log.image_count || 0);
    cur.failed += getUsageFailureCount(log);
    cur.actions.add(usageActionLabel(action));
    cur.employees.add(String(log.username || '未记录账号'));
    if (log.api_group_name) cur.groups.add(String(log.api_group_name));
    map.set(model, cur);
  });

  return Array.from(map.entries())
    .map(([model, value]) => {
      const total = value.success + value.failed;
      return {
        model,
        actions: Array.from(value.actions).filter(Boolean).sort(),
        employees: Array.from(value.employees).filter(Boolean).sort(),
        groups: Array.from(value.groups).filter(Boolean).sort(),
        runs: value.runs,
        attempts: value.attempts,
        success: value.success,
        failed: value.failed,
        total,
        rate: successRate(value.success, value.failed),
      } satisfies ModelUsageStat;
    })
    .sort((a, b) => b.total - a.total || b.runs - a.runs || a.model.localeCompare(b.model));
}

export function summarizeTopModel(logs: UsageStatLog[]) {
  const stats = buildModelUsageStats(logs, { excludeActions: ['reverse_prompt'] });
  const top = stats[0];
  if (!top) return '-';
  return `${top.model}：${top.success} 成 / ${top.failed} 败`;
}
