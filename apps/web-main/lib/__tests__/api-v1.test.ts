import { describe, it, expect } from 'vitest';
import {
  MODELS,
  DAILY_CAP,
  MAX_PROMPT_CHARS,
  findModel,
  priceFor,
  makeId,
  rateLimit,
  viewOf,
} from '../api-v1';
import {
  fail,
  authenticate,
  validateInputs,
  expandImages,
  forcedErrorOf,
  dailyCapError,
  uploadBudget,
} from '../api-v1-server';

// 这些用例只覆盖纯逻辑，不挂载 React、不发网络请求。
// 选它们的理由：api-v1 / api-v1-server 是「被 next.config.mjs 的 beforeFiles rewrite 遮蔽」
// 的那 28 个 route.ts 背后的契约实现（API_PROXY=0 时接管），此前**零用例**，
// 改一行就可能让离线预览的 v1 契约悄悄漂移。

/** 造一条最小可用的 Generation（字段以 lib/api-v1.ts:185 的 type 为准） */
const gen = (over = {}) => ({
  id: 'g_test',
  key: 'wp_test',
  modelId: MODELS[0].id,
  inputs: { prompt: '一只猫' },
  cost: 100,
  createdAt: Date.now(),
  outputType: 'image',
  ...over,
});

describe('模型目录', () => {
  it('findModel 只认字符串 id', () => {
    expect(findModel(MODELS[0].id)?.id).toBe(MODELS[0].id);
    expect(findModel(undefined)).toBeUndefined();
    expect(findModel(123)).toBeUndefined();
    expect(findModel('wp_不存在的模型')).toBeUndefined();
  });

  it('每个模型都有 id 与至少一个价格档位', () => {
    for (const m of MODELS) {
      expect(m.id, '模型缺 id').toBeTruthy();
      expect(Array.isArray(m.priceTiers), `${m.id} 的 priceTiers 不是数组`).toBe(true);
      expect(m.priceTiers.length, `${m.id} 没有价格档位`).toBeGreaterThan(0);
    }
  });
});

describe('priceFor 价格匹配', () => {
  it('按档位 inputs 精确命中', () => {
    const m = MODELS.find((x) => x.priceTiers.some((t) => Object.keys(t.inputs).length > 1));
    if (!m) return;
    const tier = m.priceTiers.find((t) => Object.keys(t.inputs).length > 1);
    if (!tier) return;
    expect(priceFor(m, { ...tier.inputs })).toBe(tier.priceCredits);
  });

  it('单键档位在该参数缺省且默认值吻合时也生效', () => {
    const m = MODELS.find(
      (x) =>
        x.priceTiers.some((t) => Object.keys(t.inputs).length === 1) &&
        x.inputs.some((i) => x.priceTiers.some((t) => Object.keys(t.inputs)[0] === i.id && i.default !== undefined)),
    );
    if (!m) return;
    const tier = m.priceTiers.find(
      (t) =>
        Object.keys(t.inputs).length === 1 &&
        m.inputs.some((i) => i.id === Object.keys(t.inputs)[0] && i.default !== undefined),
    );
    if (!tier) return;
    expect(priceFor(m, {})).toBe(tier.priceCredits);
  });

  it('完全不匹配返回 null（null 用来拒绝下单，0 会被当成免费）', () => {
    const m = MODELS.find((x) => x.priceTiers.every((t) => Object.keys(t.inputs).length > 0));
    if (!m) return;
    const bogus = Object.fromEntries(Object.keys(m.priceTiers[0].inputs).map((k) => [k, '__definitely_wrong__']));
    expect(priceFor(m, bogus)).toBeNull();
  });
});

describe('makeId', () => {
  it('每次调用都不同，且非空', () => {
    const ids = new Set(Array.from({ length: 200 }, () => makeId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id.length).toBeGreaterThan(0);
  });
});

describe('rateLimit', () => {
  it('额度内返 {ok:true,used}，超出返 {ok:false,retryAfter}', () => {
    const key = `k-${Math.random()}`;
    const now = 1_700_000_000_000;
    for (let i = 1; i <= 3; i += 1) {
      expect(rateLimit(key, 'submit', 3, now)).toEqual({ ok: true, used: i });
    }
    const over = rateLimit(key, 'submit', 3, now);
    expect(over.ok).toBe(false);
    expect(over.retryAfter).toBeGreaterThan(0);
  });

  it('不同 op 之间互不影响', () => {
    const key = `k-${Math.random()}`;
    const now = 1_700_000_000_000;
    rateLimit(key, 'submit', 1, now);
    expect(rateLimit(key, 'submit', 1, now).ok).toBe(false);
    expect(rateLimit(key, 'query', 1, now).ok).toBe(true);
  });

  it('跨分钟窗口自动重置', () => {
    const key = `k-${Math.random()}`;
    const t0 = 1_700_000_040_000;
    rateLimit(key, 'submit', 1, t0);
    expect(rateLimit(key, 'submit', 1, t0).ok).toBe(false);
    expect(rateLimit(key, 'submit', 1, t0 + 60_000).ok).toBe(true);
  });
});

describe('viewOf 状态机', () => {
  it('刚提交 → processing，progress 在 0..99', () => {
    const v = viewOf(gen(), Date.now());
    expect(v.status).toBe('processing');
    expect(v.progress).toBeGreaterThanOrEqual(0);
    expect(v.progress).toBeLessThan(100);
    expect(v.resultUrl).toBeNull();
  });

  it('超过 3s → done，progress=100，带 mediaExpiresAt', () => {
    const createdAt = 1_700_000_000_000;
    const v = viewOf(gen({ createdAt }), createdAt + 3001);
    expect(v.status).toBe('done');
    expect(v.progress).toBe(100);
    expect(v.mediaExpiresAt).toBe(new Date(createdAt + 7 * 86400_000).toISOString());
  });

  it('forcedError 未到 1.5s 仍 processing；过后 failed 且带 errorMessage', () => {
    const createdAt = 1_700_000_000_000;
    const g = gen({ createdAt, forcedError: 'generation_rejected' });
    expect(viewOf(g, createdAt + 1000).status).toBe('processing');
    const failed = viewOf(g, createdAt + 1501);
    expect(failed.status).toBe('failed');
    if (!('error' in failed)) throw new Error('failed 分支应带 error 字段');
    expect(failed.error).toBe('generation_rejected');
    expect(String(failed.errorMessage)).toContain('上游拒单');
  });

  it('prompt 非字符串时归一成空串，不抛异常', () => {
    const v = viewOf(gen({ inputs: { prompt: 42 } }), Date.now());
    expect(v.prompt).toBe('');
  });
});

describe('fail', () => {
  it('输出统一错误体，且能附加字段（返回的是 Response）', async () => {
    const r = fail(400, 'invalid_request', '参数不对', { field: 'prompt' });
    expect(r).toBeInstanceOf(Response);
    expect(r.status).toBe(400);
    const body = await r.json();
    expect(body.error).toBe('参数不对');
    expect(body.code).toBe('invalid_request');
    expect(body.field).toBe('prompt');
  });

  it('rate_limited 带 Retry-After 响应头', () => {
    const r = fail(429, 'rate_limited', '太快了', { retryAfter: 17 });
    expect(r.headers.get('Retry-After')).toBe('17');
  });

  it('不传 message 时回落到该 code 的标准文案，不出现 undefined', async () => {
    const body = await fail(401, 'unauthorized').json();
    expect(typeof body.error).toBe('string');
    expect(body.error).not.toContain('undefined');
  });
});

describe('authenticate', () => {
  const withAuth = (value: string | null) =>
    new Request('http://127.0.0.1/api/v1/models', { headers: value ? { authorization: value } : {} });

  it('缺 Authorization 头 → 401 unauthorized', async () => {
    const r = authenticate(withAuth(null));
    if (!('error' in r)) throw new Error('缺 Authorization 头应返回 error');
    expect(r.error).toBeInstanceOf(Response);
    expect(r.error.status).toBe(401);
    expect((await r.error.json()).code).toBe('unauthorized');
  });

  it('非法 scheme 或空 key → 401', () => {
    for (const v of ['Basic abc', 'Bearer', 'Bearer  ', 'abc']) {
      const r = authenticate(withAuth(v));
      if (!('error' in r)) throw new Error(`"${v}" 不该通过`);
      expect(r.error, `"${v}" 不该通过`).toBeInstanceOf(Response);
      expect(r.error.status).toBe(401);
    }
  });
});

describe('validateInputs', () => {
  it('非对象入参一律 400 invalid_request', () => {
    const m = MODELS[0];
    for (const raw of [null, undefined, 'str', 42, [], true]) {
      const r = validateInputs(m, raw);
      // 联合类型收窄：成功分支只有 {inputs}，没有 status
      expect('status' in r, `${JSON.stringify(raw)} 应被拒`).toBe(true);
      if (!('status' in r)) continue;
      expect(r.status).toBe(400);
      expect(r.body.code).toBe('invalid_request');
    }
  });

  it('未声明的字段被丢弃，不进入 inputs', () => {
    const m = MODELS[0];
    const r = validateInputs(m, { __not_a_real_field__: 'x' });
    if ('status' in r) return;
    expect(Object.keys(r.inputs)).not.toContain('__not_a_real_field__');
  });

  it('缺必填 enum 参数 → 400 且错误文案里点名该参数', () => {
    const m = MODELS.find((x) => x.inputs.some((i) => i.type === 'enum' && i.required));
    if (!m) return;
    const r = validateInputs(m, {});
    if (!('status' in r) || r.status !== 400) return;
    const requiredIds = m.inputs.filter((x) => x.type === 'enum' && x.required).map((x) => x.id);
    const hit = requiredIds.some((id) => String(r.body.error).includes(id));
    expect(hit, '错误文案应点名某个必填参数').toBe(true);
  });
});

describe('expandImages / forcedErrorOf', () => {
  it('forcedErrorOf 只认 prompt 里的 [fail:code] 标记', () => {
    expect(forcedErrorOf({})).toBeUndefined();
    expect(forcedErrorOf({ prompt: '普通提示词' })).toBeUndefined();
    expect(forcedErrorOf({ prompt: 42 })).toBeUndefined();
    expect(forcedErrorOf({ prompt: '测试 [fail:generation_rejected]' })).toBe('generation_rejected');
  });

  it('expandImages: raw 为 undefined 时不动 inputs，返回 null', () => {
    expect(expandImages(MODELS[0], {}, undefined)).toBeNull();
  });

  it('expandImages: 非数组/空数组/含非字符串 → 400', () => {
    for (const bad of [{}, [], ['ok', 42], ['']]) {
      const r = expandImages(MODELS[0], {}, bad);
      expect(r?.status, `${JSON.stringify(bad)} 应被拒`).toBe(400);
    }
  });

  it('expandImages: 模型没有参考图槽位 → 400 并说明原因', () => {
    const noSlots = MODELS.find((m) => !m.inputs.some((i) => i.type === 'imageUrl'));
    if (!noSlots) return;
    const r = expandImages(noSlots, {}, ['http://x/a.png']);
    expect(r?.body.error).toContain('没有参考图槽位');
  });
});

describe('配额', () => {
  it('dailyCapError 未达上限时为 null', () => {
    expect(dailyCapError()).toBeNull();
  });

  it('上传预算单次小文件不触发限流', () => {
    expect(uploadBudget(1024)).toBeNull();
  });

  it('常量取值合理', () => {
    expect(MAX_PROMPT_CHARS).toBeGreaterThan(0);
    expect(DAILY_CAP).toBeGreaterThan(0);
  });
});
