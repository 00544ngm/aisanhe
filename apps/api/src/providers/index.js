import { callWangpaiV1 } from './wangpai.js';
import { callVolcengine } from './volcengine.js';
import { callLingjingVideo } from './lingjing.js';
import { callCatsApi } from './catsapi.js';
import { callToapis } from './toapis.js';
import { callOpenAICompat } from './openai.js';

/**
 * 上游厂商适配器注册中心。
 * 以后新增厂商（例如 opai / dianlitoken / next-router）：
 *   1. 若走标准 OpenAI 协议，直接复用 style = 'openai'（无需写新文件）；
 *   2. 若有独立异步/图生图协议，在 providers/ 下新建 <vendor>.js 并在下表注册一行即可，
 *      完全不需要修改 pipeline.js！
 */
export const PROVIDER_ADAPTERS = {
  'wangpai-v1': callWangpaiV1,
  volcengine: callVolcengine,
  catsapi: callCatsApi,
  toapis: callToapis,
};

export async function dispatchProvider(provider, gen, ctx) {
  const style = String(provider.style || 'wangpai');
  if (style === 'lingjing' && /video/i.test(String(gen.output_type || ''))) {
    return callLingjingVideo(provider, gen, ctx);
  }
  const adapter = PROVIDER_ADAPTERS[style];
  if (adapter) return adapter(provider, gen, ctx);
  return callOpenAICompat(provider, gen, ctx);
}
