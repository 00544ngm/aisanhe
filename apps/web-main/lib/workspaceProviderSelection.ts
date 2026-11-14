export type WorkspaceProviderOption = {
  id: string;
  label?: string;
  /** 供应商风格，如 'wangpai' / 'openai'；用于 id 变化后的兜底匹配 */
  style?: string;
  models?: string[];
  defaultModel?: string;
};

function providerHasModel(provider: WorkspaceProviderOption, model?: string | null) {
  const m = String(model || '').trim();
  if (!m) return false;
  return provider.defaultModel === m || (provider.models || []).includes(m);
}

export function chooseWorkspaceProvider(input: {
  providers: WorkspaceProviderOption[];
  currentProviderId?: string | null;
  currentModel?: string | null;
  defaultModel?: string | null;
  preferDefaultModel?: boolean;
}) {
  const providers = input.providers.filter((item) => item.id);
  const currentId = String(input.currentProviderId || '').trim();
  // 供应商 id 会随后台配置变化（例如后台卡片接手 .env 兜底后，id 从 wangpai 变成
  // wangpai-image），而前端把选择存在 localStorage 里。只按 id 匹配的话对不上就会
  // 静默换成别家供应商出图，所以再按 style 兜一次。
  const currentProvider =
    providers.find((item) => item.id === currentId) ||
    providers.find((item) => item.style && String(item.style).toLowerCase() === currentId.toLowerCase());
  const defaultProvider = providers.find((item) => providerHasModel(item, input.defaultModel)) || null;
  const currentModelProvider = providers.find((item) => providerHasModel(item, input.currentModel)) || null;

  const provider =
    input.preferDefaultModel && defaultProvider
      ? defaultProvider
      : currentProvider || defaultProvider || currentModelProvider || providers[0] || null;
  const models = provider?.models?.length ? provider.models : [];
  const fallbackModel = provider?.defaultModel || models[0] || String(input.defaultModel || input.currentModel || '');
  const keepCurrentModel = !input.preferDefaultModel && providerHasModel(provider || {}, input.currentModel);
  const model = keepCurrentModel
    ? String(input.currentModel)
    : fallbackModel;

  return {
    providerId: provider?.id || '',
    model,
  };
}
