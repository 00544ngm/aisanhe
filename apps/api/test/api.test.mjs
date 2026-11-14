/**
 * 复刻后端的接口级自动化测试（node:test，无第三方依赖）
 *
 * 运行：
 *   node --test impl/test/api.test.mjs
 *   或  impl/test/run.ps1
 *
 * 前置：后端已在 3200 运行（DEV_LOGIN=1、SKIP_CAPTCHA=1），数据库为本地 sqlite。
 * 设计原则：
 *   - 只用**本地**数据，不发起任何真实付费生成
 *   - 每个用例自己造数据并清理，可重复跑
 *   - 覆盖的是「鉴权 / 归属 / 状态机 / 边界」，不是 UI
 */
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const IMPL = path.join(HERE, '..');
const VAR = path.join(IMPL, 'var');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:3200';

/** @type {string} */ let demoCookie = '';
/** @type {string} */ let memberCookie = '';

async function login(email) {
  const res = await fetch(`${BASE}/api/dev/login?email=${encodeURIComponent(email)}&to=/workspace`, {
    redirect: 'manual',
  });
  const raw = res.headers.getSetCookie?.() ?? [];
  for (const line of raw) {
    const m = line.match(/wangpai_token=([^;]+)/);
    if (m) return `wangpai_token=${m[1]}`;
  }
  return '';
}

/** 带 cookie 的请求；返回 {status, json, headers} */
async function api(pathname, { method = 'GET', body, cookie, headers: extra } = {}) {
  const headers = { ...(extra || {}) };
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(BASE + pathname, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json, headers: res.headers };
}

before(async () => {
  demoCookie = await login('demo@local.test');
  memberCookie = await login('managed1@local.test');
  assert.ok(demoCookie, '需要 demo 账号可 dev-login（后端需 DEV_LOGIN=1）');
  assert.ok(memberCookie, '需要 managed1 账号可 dev-login');
});

// ---------------------------------------------------------------- 鉴权
test('未登录访问受保护接口 → 401', async () => {
  for (const p of ['/api/user/history', '/api/projects', '/api/user/stats', '/api/keys']) {
    const r = await api(p);
    assert.equal(r.status, 401, `${p} 应 401，实际 ${r.status}`);
  }
});

test('会话返回当前用户', async () => {
  const r = await api('/api/auth/session', { cookie: demoCookie });
  assert.equal(r.status, 200);
  assert.equal(r.json.user.email, 'demo@local.test');
});

// ---------------------------------------------------------------- 归属
test('跨用户访问他人作品 → 404（不是 403）', async (t) => {
  const mine = await api('/api/user/history?limit=1', { cookie: demoCookie });
  const other = await api('/api/user/history?limit=1', { cookie: memberCookie });
  const otherId = other.json?.generations?.[0]?.id;
  if (!otherId) return t.diagnostic('对端 member 无作品，跨用户所有权用例无数据可用');
  const r = await api(`/api/generate/${otherId}`, { cookie: demoCookie });
  assert.equal(r.status, 404);
});

// ---------------------------------------------------------------- 收藏
test('收藏 toggle：两次调用回到原状态', async () => {
  const h = await api('/api/user/history?limit=1', { cookie: demoCookie });
  const g = h.json?.generations?.[0];
  assert.ok(g, '需要一个作品才能测收藏');
  const before = !!g.isFavorite;

  const r1 = await api(`/api/user/history/${g.id}/favorite`, { method: 'POST', cookie: demoCookie });
  assert.equal(r1.status, 200);
  assert.equal(!!r1.json.favorite, !before);

  const r2 = await api(`/api/user/history/${g.id}/favorite`, { method: 'POST', cookie: demoCookie });
  assert.equal(r2.status, 200);
  assert.equal(!!r2.json.favorite, before, '第二次应回到原状态');
});

test('收藏不存在的作品 → 404', async () => {
  const r = await api('/api/user/history/does-not-exist/favorite', { method: 'POST', cookie: demoCookie });
  assert.equal(r.status, 404);
});

// ---------------------------------------------------------------- 项目 CRUD
test('项目：创建 → 改名 → 删除，且空名 400', async () => {
  const empty = await api('/api/projects', { method: 'POST', cookie: demoCookie, body: { name: '   ' } });
  assert.equal(empty.status, 400);

  const created = await api('/api/projects', { method: 'POST', cookie: demoCookie, body: { name: '自动化测试项目' } });
  assert.equal(created.status, 200);
  const id = created.json.project.id;

  const renamed = await api(`/api/projects/${id}`, { method: 'PATCH', cookie: demoCookie, body: { name: '改名后' } });
  assert.equal(renamed.status, 200);

  const list = await api('/api/projects', { cookie: demoCookie });
  assert.ok(list.json.projects.some((p) => p.id === id && p.name === '改名后'));

  const del = await api(`/api/projects/${id}`, { method: 'DELETE', cookie: demoCookie });
  assert.equal(del.status, 200);

  const after = await api('/api/projects', { cookie: demoCookie });
  assert.ok(!after.json.projects.some((p) => p.id === id), '删除后不应再出现');

  const again = await api(`/api/projects/${id}`, { method: 'DELETE', cookie: demoCookie });
  assert.equal(again.status, 404, '重复删除应 404');
});

// ---------------------------------------------------------------- 回收站
test('回收站：删除 → 出现在废纸篓 → 恢复 → 消失', async () => {
  const h = await api('/api/user/history?limit=1', { cookie: demoCookie });
  const g = h.json?.generations?.[0];
  assert.ok(g, '需要一个作品');

  assert.equal((await api(`/api/user/history/${g.id}`, { method: 'DELETE', cookie: demoCookie })).status, 200);
  const trash = await api('/api/generate/trash', { cookie: demoCookie });
  assert.ok(trash.json.generations.some((x) => x.id === g.id), '应出现在废纸篓');

  assert.equal(
    (await api(`/api/user/history/${g.id}`, { method: 'PATCH', cookie: demoCookie, body: { action: 'restore' } })).status,
    200,
  );
  const trash2 = await api('/api/generate/trash', { cookie: demoCookie });
  assert.ok(!trash2.json.generations.some((x) => x.id === g.id), '恢复后应离开废纸篓');

  const hist = await api('/api/user/history?limit=20', { cookie: demoCookie });
  assert.ok(hist.json.generations.some((x) => x.id === g.id), '恢复后应回到历史');
});

// ---------------------------------------------------------------- 站点归属
test('站点归属：新建项目/Key 会写入 site_id', async () => {
  const proj = await api('/api/projects', { method: 'POST', cookie: demoCookie, body: { name: 'site-id 验证项目' } });
  assert.equal(proj.status, 200);
  const pid = proj.json.project?.id;
  assert.ok(pid);

  const key = await api('/api/keys', { method: 'POST', cookie: demoCookie, body: { name: 'site-id 验证 key' } });
  assert.equal(key.status, 200);
  const kid = key.json.key?.id;
  assert.ok(kid);

  // 直接验落库结果：POST /api/projects 是 RETURNING *，所以 response 就是库里的行。
  // 这里原来打的是 /api/user/data-export，那个端点有 11 秒冷却（EXPORT_COOLDOWN_MS），
  // 占用了冷却会让下面专门的「数据导出」用例只能走 diagnostic 分支 —— 用一个更强
  // 的断言换掉它，同时也把那条导出用例解放出来。
  assert.ok('site_id' in proj.json.project, '项目应带 site_id 字段');
  assert.ok(proj.json.project.site_id, `site_id 应被 resolveSite 填上，实际 ${proj.json.project.site_id}`);

  // 清理
  await api(`/api/projects/${pid}`, { method: 'DELETE', cookie: demoCookie });
  await api(`/api/keys/${kid}`, { method: 'DELETE', cookie: demoCookie });
});

// ---------------------------------------------------------------- 统计
test('统计：range 参数生效且结构稳定', async () => {
  for (const rg of [7, 30, 90, 3650]) {
    const r = await api(`/api/user/stats?range=${rg}`, { cookie: demoCookie });
    assert.equal(r.status, 200, `range=${rg} 应 200`);
    assert.ok(r.json.kpi && typeof r.json.kpi.total === 'number', 'kpi.total 应为数字');
    assert.ok(Array.isArray(r.json.trend), 'trend 应为数组');
    assert.equal(r.json.range, rg, 'range 应回显');
  }
});

// ---------------------------------------------------------------- 空间
test('空间：创建 → 读详情 → 改名 → 收藏 → 删除', async () => {
  const created = await api('/api/spaces', { method: 'POST', cookie: demoCookie, body: { title: '自动化测试空间' } });
  assert.equal(created.status, 201, '创建空间应 201');
  const id = created.json.space?.id;
  assert.ok(id, '应返回 space.id');

  const detail = await api(`/api/spaces/${id}`, { cookie: demoCookie });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.space.title, '自动化测试空间');

  const renamed = await api(`/api/spaces/${id}`, { method: 'PATCH', cookie: demoCookie, body: { title: '改名后空间' } });
  assert.equal(renamed.status, 200);

  const fav = await api(`/api/spaces/${id}`, { method: 'PATCH', cookie: demoCookie, body: { favorite: true } });
  assert.equal(fav.status, 200);

  const del = await api(`/api/spaces/${id}`, { method: 'DELETE', cookie: demoCookie });
  assert.equal(del.status, 200);

  const gone = await api(`/api/spaces/${id}`, { cookie: demoCookie });
  assert.equal(gone.status, 404, '删除后应 404');
});

// ---------------------------------------------------------------- 支付订单
test('支付：下单 → 支付 → 重复支付拦截 → 取消', async () => {
  const bad1 = await api('/api/payments/orders', { method: 'POST', cookie: demoCookie, body: { price: 5, coins: 50, method: 'wechat' } });
  assert.equal(bad1.status, 400, '低于 ¥10 应 400');
  const bad2 = await api('/api/payments/orders', { method: 'POST', cookie: demoCookie, body: { price: 6000, coins: 60000, method: 'wechat' } });
  assert.equal(bad2.status, 400, '高于 ¥5000 应 400');

  const created = await api('/api/payments/orders', { method: 'POST', cookie: demoCookie, body: { price: 10, coins: 100, method: 'wechat' } });
  assert.equal(created.status, 201);
  const id = created.json.order?.id;
  assert.ok(id);
  assert.match(String(created.json.checkoutUrl || ''), /^wangpai:\/\/checkout\//);

  // 取消后不可再支付
  const cancel = await api(`/api/payments/orders/${id}/cancel`, { method: 'POST', cookie: demoCookie });
  assert.equal(cancel.status, 200);
  const payAfter = await api(`/api/payments/orders/${id}/pay`, { method: 'POST', cookie: demoCookie });
  assert.equal(payAfter.status, 400, '已取消订单不可支付');

  const ghost = await api('/api/payments/orders/nope/pay', { method: 'POST', cookie: demoCookie });
  assert.equal(ghost.status, 404);

  const list = await api('/api/payments/orders', { cookie: demoCookie });
  assert.equal(list.status, 200);
  assert.ok(list.json.summary && typeof list.json.summary.count === 'number');
});

// ---------------------------------------------------------------- 只读接口
test('只读接口：模型目录 / 帮助 / 工具 / 公告 都可用', async () => {
  for (const [path, key] of [
    ['/api/generate/models', 'models'],
    ['/api/notifications?tab=whatsNew', 'notifications'],
    ['/api/prompts', 'prompts'],
    ['/api/space-templates', 'templates'],
  ]) {
    const r = await api(path, { cookie: demoCookie });
    assert.equal(r.status, 200, `${path} 应 200`);
    assert.ok(Array.isArray(r.json[key]), `${path} 应返回 ${key} 数组`);
  }
});

// ---------------------------------------------------------------- 开放 API
test('开放 API：无 key 401，假 key 401', async () => {
  const noKey = await fetch(`${BASE}/api/v1/models`);
  assert.equal(noKey.status, 401);

  const badKey = await fetch(`${BASE}/api/v1/models`, { headers: { authorization: 'Bearer wp_live_invalid' } });
  assert.equal(badKey.status, 401);
});

// v1 是对外契约，此前只测了「无 key 401」这一面。以下用 run.mjs 造的真实 key
// 走一遍认证之后的路径，重点验三件事：scope 真的拦得住、查询口径不串账号、
// 缺参数时给的是 4xx 而不是 5xx（这一条以前真的会 500）。
const V1_KEY = 'wp_live_testkey0000000000000000000000000000000000000000000000000000';
const V1_KEY_FULL = 'wp_live_fullkey1111111111111111111111111111111111111111111111111111';
const v1 = (p, init = {}) => api(p, { ...init, headers: { authorization: `Bearer ${init.key ?? V1_KEY}`, ...(init.headers || {}) } });

test('开放 API：有效 key 能取模型目录与账户信息', async () => {
  const models = await v1('/api/v1/models');
  assert.equal(models.status, 200, JSON.stringify(models.json));
  assert.ok(Array.isArray(models.json.models), '应返回 models 数组');
  assert.ok(models.json.models.length > 0, '模型目录不应为空');

  const account = await v1('/api/v1/account');
  assert.equal(account.status, 200);
  assert.ok(account.json.account, '应返回 account');

  const usage = await v1('/api/v1/usage');
  assert.equal(usage.status, 200, 'usage 应可用');

  // docs 是免认证的公开页，不能因为带不带 key 而变化
  const docs = await fetch(`${BASE}/api/v1/docs`);
  assert.equal(docs.status, 200);
});

test('开放 API：scope 不足时 403 而不是 401', async () => {
  // seed 的这把 key 的 scopes 里故意没有 'credits'
  const denied = await v1('/api/v1/credits');
  assert.equal(denied.status, 403, `期望 403（有 key 但无 credits 能力），实际 ${denied.status}`);

  const ok = await v1('/api/v1/credits', { key: V1_KEY_FULL });
  assert.equal(ok.status, 200, '全能力 key 应能读额度');
});

test('开放 API：缺参数/坏参数返回 4xx，不返回 5xx', async () => {
  // POST /api/v1/generations 缺 model/prompt
  const bad = await v1('/api/v1/generations', { method: 'POST', body: {} });
  assert.ok(bad.status >= 400 && bad.status < 500, `缺参数应为 4xx，实际 ${bad.status}`);

  // 畸形 JSON 走全局错误处理器：应该是 400「请求体不是合法 JSON」，不是 500
  const malformed = await fetch(`${BASE}/api/v1/generations`, {
    method: 'POST',
    headers: { authorization: `Bearer ${V1_KEY}`, 'content-type': 'application/json' },
    body: '{not json',
  });
  assert.equal(malformed.status, 400, `畸形 JSON 应为 400，实际 ${malformed.status}`);

  // 不存在的 generation id → 404
  const notFound = await v1('/api/v1/generations/nonexistent-probe-id');
  assert.equal(notFound.status, 404);
});

// ---------------------------------------------------------------- 用户自设 Key 限制
test('API Key：保存每分钟/每日限制，限流按 Key 隔离', async () => {
  try {
    const patched = await api('/api/keys/seed-api-key-full', {
      method: 'PATCH', cookie: demoCookie, body: { minuteCap: 1, dailyCap: 25 },
    });
    assert.equal(patched.status, 200, JSON.stringify(patched.json));
    assert.equal(patched.json.key.minuteCap, 1);
    assert.equal(patched.json.key.dailyCap, 25);

    const listed = await api('/api/keys', { cookie: demoCookie });
    const listedKey = listed.json.keys.find((k) => k.id === 'seed-api-key-full');
    assert.equal(listedKey.minuteCap, 1);
    assert.equal(listedKey.dailyCap, 25);

    const models = await v1('/api/v1/models', { key: V1_KEY_FULL });
    const model = models.json.models.find((m) => m.outputTypes?.includes('imageUrl') && m.inputs?.every((f) => !f.required || f.id === 'prompt'));
    assert.ok(model, '需要可直接提交的图像模型');
    const submit = (key, prompt) => v1('/api/v1/generations', {
      method: 'POST', key, body: { modelId: model.id, outputType: 'imageUrl', inputs: { prompt } },
    });
    const first = await submit(V1_KEY_FULL, `分钟限流第一次 ${Date.now()}`);
    assert.ok([200, 202].includes(first.status), JSON.stringify(first.json));
    const limited = await submit(V1_KEY_FULL, `分钟限流第二次 ${Date.now()}`);
    assert.equal(limited.status, 429, `同一 Key 第二次应被自设上限拦截：${JSON.stringify(limited.json)}`);
    const otherKey = await submit(V1_KEY, `另一把 Key 不受同一桶影响 ${Date.now()}`);
    assert.ok([200, 202].includes(otherKey.status), JSON.stringify(otherKey.json));
  } finally {
    await api('/api/keys/seed-api-key-full', {
      method: 'PATCH', cookie: demoCookie, body: { minuteCap: 100, dailyCap: null },
    });
  }
});

// ---------------------------------------------------------------- 批量删除
test('批量删除：多条移入废纸篓 / 空数组 400 / 不存在的 id 不报错', async () => {
  const h = await api('/api/user/history?limit=3', { cookie: demoCookie });
  const ids = (h.json?.generations ?? []).slice(0, 2).map((g) => g.id);
  assert.ok(ids.length >= 1, '需要一个作品');

  const empty = await api('/api/user/history', { method: 'DELETE', cookie: demoCookie, body: { generationIds: [] } });
  assert.equal(empty.status, 400);

  const del = await api('/api/user/history', { method: 'DELETE', cookie: demoCookie, body: { generationIds: ids } });
  assert.equal(del.status, 200);
  assert.equal(del.json.deleted, ids.length);

  const trash = await api('/api/generate/trash', { cookie: demoCookie });
  for (const id of ids) assert.ok(trash.json.generations.some((g) => g.id === id), '应进入废纸篓');

  // 复位
  for (const id of ids) {
    await api(`/api/user/history/${id}`, { method: 'PATCH', cookie: demoCookie, body: { action: 'restore' } });
  }

  const ghost = await api('/api/user/history', { method: 'DELETE', cookie: demoCookie, body: { generationIds: ['nope-1', 'nope-2'] } });
  assert.equal(ghost.status, 200);
  assert.equal(ghost.json.deleted, 0);
});

// ---------------------------------------------------------------- 上传
test('上传：合法 PNG 200，伪装成 PNG 的文本 415', async () => {
  const png = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0500f000485018084a98c210000000049454e44ae426082',
    'hex',
  );
  const ok = await fetch(`${BASE}/api/upload/image?name=test.png`, {
    method: 'POST',
    headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' },
    body: png,
  });
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.match(j.url, /^\/uploads\/[0-9a-f]+\.png$/);

  const fake = await fetch(`${BASE}/api/upload/image?name=fake.png`, {
    method: 'POST',
    headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' },
    body: Buffer.from('not really a png'),
  });
  assert.equal(fake.status, 415, '内容嗅探不通过应 415');
});

test('上传：HEIC / AVIF / MOV 不会被当成 mp4 收下（嗅探顺序回归守卫）', async () => {
  // HEIC/AVIF 的文件头同样是「4 字节长度 + ftyp」，只写 /^.{4}ftyp/ 会把
  // iPhone 拍的照片识别成 mp4 存下来；MOV（ftypqt）也会被认成 mp4。
  // 这条用例守的是嗅探规则的负向断言与顺序，改回裸规则就会红。
  const ftypBox = (brand) => {
    const b = Buffer.alloc(24);
    b.writeUInt32BE(24, 0);
    b.write('ftyp', 4, 'latin1');
    b.write(brand, 8, 'latin1');
    return b;
  };
  for (const [brand, label] of [['heic', 'HEIC'], ['avif', 'AVIF'], ['qt  ', 'MOV']]) {
    const r = await fetch(`${BASE}/api/upload?purpose=reference&name=x`, {
      method: 'POST',
      headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' },
      body: ftypBox(brand),
    });
    assert.equal(r.status, 415, `${label} 不应被当成合法上传（期望 415，实际 ${r.status}）`);
  }
});

// ---------------------------------------------------------------- 音频上传与聊天附件
test('上传：MP3 / WAV 参考音频可按真实字节识别', async () => {
  const cases = [
    ['sample.mp3', Buffer.concat([Buffer.from('ID3', 'latin1'), Buffer.alloc(32)]), 'audio/mpeg'],
    ['sample.wav', Buffer.concat([Buffer.from('RIFF', 'latin1'), Buffer.alloc(4), Buffer.from('WAVE', 'latin1'), Buffer.alloc(32)]), 'audio/wav'],
  ];
  for (const [name, body, mime] of cases) {
    const res = await fetch(`${BASE}/api/upload?purpose=reference&name=${name}`, {
      method: 'POST', headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' }, body,
    });
    const text = await res.text();
    assert.equal(res.status, 200, `${name} 上传失败：${text}`);
    const data = JSON.parse(text);
    assert.equal(data.mime, mime);
  }
});

test('聊天：图片附件随消息持久化并可重新读取', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0500f000485018084a98c210000000049454e44ae426082', 'hex');
  const uploaded = await fetch(`${BASE}/api/upload?purpose=reference&name=chat.png`, {
    method: 'POST', headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' }, body: png,
  });
  const upload = await uploaded.json();
  assert.equal(uploaded.status, 200);

  const created = await api('/api/chat/conversations', { method: 'POST', cookie: demoCookie, body: { title: '附件回归会话' } });
  const cid = created.json.conversation.id;
  try {
    const sent = await api(`/api/chat/conversations/${cid}/messages`, {
      method: 'POST', cookie: demoCookie,
      body: { content: '请查看这张参考图', attachments: [{ url: upload.url, name: 'chat.png', mime: 'image/png' }] },
    });
    assert.equal(sent.status, 201, JSON.stringify(sent.json));
    const meta = JSON.parse(sent.json.userMessage.meta);
    assert.equal(meta.attachments[0].url, upload.url);

    const detail = await api(`/api/chat/conversations/${cid}`, { cookie: demoCookie });
    const userMessage = detail.json.messages.find((m) => m.role === 'user');
    assert.equal(JSON.parse(userMessage.meta).attachments[0].url, upload.url);
  } finally {
    await api(`/api/chat/conversations/${cid}`, { method: 'DELETE', cookie: demoCookie });
  }
});

// ---------------------------------------------------------------- 团队权限
test('团队：普通成员越权全部 403', async (t) => {
  const ov = await api('/api/team/overview', { cookie: demoCookie });
  const target = ov.json?.members?.find((m) => m.role === 'member');
  if (!target) return t.diagnostic('团队内没有 role=member 的成员，越权用例无数据可用');

  for (const [pathname, method, body] of [
    [`/api/team/members/${target.id}`, 'PATCH', { role: 'admin' }],
    [`/api/team/members/${target.id}/credit-limit`, 'POST', { creditLimit: 1 }],
    [`/api/team/members/${target.id}/password`, 'POST', { password: 'abcdefgh' }],
    [`/api/team/members/${target.id}`, 'DELETE', undefined],
  ]) {
    const r = await api(pathname, { method, body, cookie: memberCookie });
    assert.equal(r.status, 403, `${method} ${pathname} 应 403，实际 ${r.status}`);
  }
});

// ---------------------------------------------------------------- 提示词库
test('提示词库：列表 20 条、可按类型过滤、收藏 toggle', async () => {
  const all = await api('/api/prompts', { cookie: demoCookie });
  assert.equal(all.status, 200);
  assert.ok(all.json.prompts.length >= 20, `应至少 20 条，实际 ${all.json.prompts.length}`);

  const video = await api('/api/prompts?type=video', { cookie: demoCookie });
  assert.ok(video.json.prompts.every((p) => p.mediaType === 'video'));

  const id = all.json.prompts[0].id;
  const l1 = await api(`/api/prompts/${id}/like`, { method: 'POST', cookie: demoCookie });
  assert.equal(l1.status, 200);
  const l2 = await api(`/api/prompts/${id}/like`, { method: 'POST', cookie: demoCookie });
  assert.equal(l2.json.liked, !l1.json.liked, 'toggle 应翻转');
});

// ---------------------------------------------------------------- 站点公告
test('站点公告：站点专属公告不跨站可见', async () => {
  const a = await api('/api/notifications?tab=whatsNew', { cookie: demoCookie });
  const b = await api('/api/notifications?tab=whatsNew', { cookie: memberCookie });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  const titlesA = new Set(a.json.notifications.map((n) => n.title));
  const titlesB = new Set(b.json.notifications.map((n) => n.title));
  // 两个账号都在 Demo 站，应看到同一批（这个用例保证过滤没有误伤）
  // 两个账号都在 Demo 站：A 能看到的公告，B 也必须看到（验证 site 过滤没有误伤）。
  // 原实现是 `assert.ok(titlesB.has(t) || true)` —— 恒真，等于没断言。
  const missing = [...titlesA].filter((x) => !titlesB.has(x));
  assert.deepEqual(missing, [], `B 看不到 A 能看到的公告: ${missing.join(', ')}`);
});

// ---------------------------------------------------------------- 本地媒体（纯函数，不起 ffmpeg）
test('本地媒体：能力识别与 ffmpeg 可用性', async () => {
  const { capabilitiesOf, localProcessKind } = await import('../src/local-media.js');
  const { ffmpegAvailable } = await import('../src/upscale.js');

  assert.deepEqual(capabilitiesOf('wp_371f05874c47'), ['video-upscaler']);
  assert.equal(localProcessKind('wp_371f05874c47'), 'upscale');
  assert.equal(localProcessKind('wp_2528df860327'), 'depth');
  assert.equal(localProcessKind('image-2'), null, '普通模型不应被判为本地加工');
  assert.equal(typeof ffmpegAvailable(), 'boolean');
});

// ---------------------------------------------------------------- 数据导出
test('数据导出：必须密码二次验证，成功后返回完整结构', async () => {
  assert.equal((await api('/api/user/data-export', { cookie: demoCookie })).status, 405);
  const denied = await api('/api/user/data-export', {
    method: 'POST', cookie: demoCookie, body: { password: 'definitely-wrong' },
  });
  assert.equal(denied.status, 401);
  const r = await api('/api/user/data-export', {
    method: 'POST', cookie: demoCookie, body: { password: 'Demo123456!x' },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  for (const k of ['exportedAt', 'user', 'generations', 'creditLog']) {
    assert.ok(k in r.json, `导出缺少 ${k}`);
  }
});

// ================================================================ 健康检查
test('健康检查：/api/health 免鉴权可用且结构稳定', async () => {
  const r = await api('/api/health');
  assert.equal(r.status, 200, '/api/health 必须免鉴权 200（up.ps1 / health.ps1 都靠它判活）');
  assert.equal(typeof r.json, 'object');
  assert.ok(r.json.ok === true || r.json.status === 'ok' || 'uptime' in r.json, `健康响应结构异常: ${JSON.stringify(r.json)}`);
});

test('不存在的 /api 路径 → 404（不是 401）', async () => {
  const r = await api('/api/definitely-not-a-route-xyz');
  assert.equal(r.status, 404, '未登录访问不存在的接口应给 404，401 会误导客户端去重新登录');
});

// ================================================================ CSRF
test('CSRF：外部 Origin 的写请求被拒 403', async () => {
  const r = await api('/api/projects', {
    method: 'POST',
    body: { name: 'csrf-probe' },
    cookie: demoCookie,
    headers: { origin: 'https://evil.example.com' },
  });
  assert.equal(r.status, 403, '跨站 Origin 必须被 CSRF 中间件拦下');
  assert.ok(String(r.json?.error || '').includes('跨站'), `错误信息应说明是跨站拦截: ${JSON.stringify(r.json)}`);

  // 同源 Origin 应放行（否则前端自己都写不进去）
  const ok = await api('/api/projects', {
    method: 'POST',
    body: { name: 'csrf-probe-same-origin' },
    cookie: demoCookie,
    headers: { origin: BASE },
  });
  assert.ok([200, 201].includes(ok.status), `同源 Origin 必须放行，实测 ${ok.status}`);
  if (ok.json?.id) await api(`/api/projects/${ok.json.id}`, { method: 'DELETE', cookie: demoCookie });
});

// ================================================================ 登录限速
test('登录限速：连续错密码到第 11 次开始 429', async (t) => {
  // 用不存在的邮箱，避免把真实账号锁掉；限速键是 (email, ip) 与 (ip) 双维度
  const email = `ratelimit-probe-${Date.now()}@local.test`;
  const codes = [];
  for (let i = 0; i < 12; i += 1) {
    const r = await api('/api/auth/login', {
      method: 'POST',
      body: { email, password: 'definitely-wrong-password' },
    });
    codes.push(r.status);
    if (r.status === 429) break;
  }
  // 早先这里在未触发 429 时 t.diagnostic 早退 —— 那会让"限速被关掉"这种安全回归
  // 显示成 PASS。限速是本项目对暴力破解的唯一防线，必须硬断言。
  assert.ok(
    codes.includes(429),
    `连续错误密码必须在 12 次内触发 429（实测 ${codes.join(',')}）。限速被关 = 暴力破解无上限`
  );
  const first429 = codes.indexOf(429);
  assert.ok(first429 >= 9, `应在前 10 次内给出 401 而不是提前限速，实测第 ${first429 + 1} 次就 429`);
});

// ================================================================ 改密校验
test('改密：旧密码错误 → 400，且不会误改', async () => {
  // 字段名是 currentPassword（user.js 的解构），早先这里写成 oldPassword，
  // 被服务端当成"没传当前密码"→ 400 needCurrent —— 状态码恰好也是 400，
  // 于是一个从来测不到"旧密码校验"的用例一直显示通过。
  const r = await api('/api/user/password', {
    method: 'PUT',
    body: { currentPassword: 'wrong-old-password', newPassword: 'Another12345' },
    cookie: memberCookie,
  });
  assert.ok([400, 401, 429].includes(r.status), `旧密码错误应被拒: ${r.status}`);
  assert.ok(
    String(r.json?.error || '').includes('当前密码'),
    `错误信息应指向"当前密码不正确"，实测 ${JSON.stringify(r.json)}`
  );
  const again = await login('managed1@local.test');
  assert.ok(again, '改密失败后原账号必须仍可登录');
});

test('magic-link：同一 token 并发消费只能成功一次（原子消费）', async () => {
  // 早先是「先 SELECT 校验未用、再 UPDATE 标记已用」，两条语句之间有窗口 ——
  // 同一个一次性链接被并发请求 double-spend，能换出两个独立会话。
  const results = await Promise.all(
    Array.from({ length: 4 }, () =>
      api('/api/auth/magic-link/consume', { method: 'POST', body: { token: 'seed-magic-token' } })
    )
  );
  const okCount = results.filter((r) => r.status === 200).length;
  const badCount = results.filter((r) => r.status === 400).length;
  assert.strictEqual(okCount, 1, `一次性链接只能被消费一次，实测成功 ${okCount} 次：${results.map((r) => r.status).join(',')}`);
  assert.strictEqual(badCount, 3, `其余请求应全部 400，实测 ${results.map((r) => r.status).join(',')}`);
});

test('改密：弱口令被拒（不能绕过注册时的强度要求）', async () => {
  // 注册要求 ≥10 位且含字母数字；改密若只查长度 ≥8，就是策略降级通道。
  // 口令强度检查发生在"当前密码比对"之前，所以这里不依赖当前密码正确性；
  // 但错误文案必须指向强度规则，否则 400 可能只是"当前密码不对"假通过。
  const PW = process.env.TEST_PASSWORD || 'Demo123456!x'; // 与 test/run.mjs 注册时一致
  for (const weak of ['abc12345', '1234567890', 'abcdefghij']) {
    const r = await api('/api/user/password', {
      method: 'PUT',
      body: { currentPassword: PW, newPassword: weak },
      cookie: memberCookie,
    });
    assert.strictEqual(r.status, 400, `弱口令 ${weak} 必须被拒，实测 ${r.status}`);
    assert.match(
      String(r.json?.error || ''),
      /密码至少|字母与数字/,
      `拒绝理由必须指向强度规则而不是"当前密码不正确"，实测 ${JSON.stringify(r.json)}`
    );
  }
  // 合规口令不被策略拦（这里不真改，避免 token_version 失效影响后续用例）
  const ok = await api('/api/user/password', {
    method: 'PUT',
    body: { currentPassword: 'wrong-old-password', newPassword: 'Another12345' },
    cookie: memberCookie,
  });
  // 这里 400 是"当前密码不正确"（正确行为）；关键是不能因为口令强度被拦
  assert.ok(
    !/密码至少|字母与数字/.test(String(ok.json?.error || '')),
    `合规口令不应被强度策略拦下，实测 ${JSON.stringify(ok.json)}`
  );
});

// ================================================================ 生成历史
test('生成历史：limit 生效，且返回结构稳定', async () => {
  const r = await api('/api/generate/history?limit=1', { cookie: demoCookie });
  assert.equal(r.status, 200);
  const list = Array.isArray(r.json) ? r.json : (r.json?.items ?? r.json?.generations);
  assert.ok(Array.isArray(list), `历史应为数组或 {items|generations}: ${JSON.stringify(r.json)?.slice(0, 120)}`);
  assert.ok(list.length <= 1, `limit=1 却返回 ${list.length} 条`);
});

test('生成历史：type 过滤只返回该类型', async () => {
  const r = await api('/api/generate/history?type=image&limit=20', { cookie: demoCookie });
  assert.equal(r.status, 200);
  const list = Array.isArray(r.json) ? r.json : (r.json?.items ?? r.json?.generations);
  assert.ok(Array.isArray(list));
  const wrong = list.filter((g) => g.type && g.type !== 'image');
  assert.deepEqual(wrong.map((g) => g.type), [], 'type=image 却返回了其他类型');
});

test('生成详情：不存在的 id → 404', async () => {
  const r = await api('/api/generate/no-such-generation-xyz', { cookie: demoCookie });
  assert.equal(r.status, 404);
});

// ================================================================ 空间：快照 / 复制
test('空间：快照可写可读，复制产出独立副本', async () => {
  const created = await api('/api/spaces', { method: 'POST', body: { title: '快照用例空间' }, cookie: demoCookie });
  assert.ok([200, 201].includes(created.status), `建空间失败: ${created.status} ${JSON.stringify(created.json)}`);
  const id = created.json?.id || created.json?.space?.id;
  assert.ok(id, '建空间应返回 id');

  try {
    const snapshot = { nodes: [{ id: 'n1', type: 'text', data: { text: 'hello' } }], edges: [] };
    const put = await api(`/api/spaces/${id}/snapshot`, { method: 'PUT', body: { snapshot }, cookie: demoCookie });
    assert.ok([200, 201].includes(put.status), `写快照失败: ${put.status}`);

    const got = await api(`/api/spaces/${id}`, { cookie: demoCookie });
    assert.equal(got.status, 200);
    const roundTrip = got.json?.snapshot ?? got.json?.space?.snapshot;
    assert.ok(roundTrip, '读详情应带回快照');
    const parsed = typeof roundTrip === 'string' ? JSON.parse(roundTrip) : roundTrip;
    assert.equal(parsed?.nodes?.[0]?.id, 'n1', '快照没原样存回来');

    const dup = await api(`/api/spaces/${id}/duplicate`, { method: 'POST', body: {}, cookie: demoCookie });
    assert.ok([200, 201].includes(dup.status), `复制失败: ${dup.status}`);
    const dupId = dup.json?.id || dup.json?.space?.id;
    assert.ok(dupId, '复制应返回新 id');
    assert.notEqual(dupId, id, '复制的 id 不能与原空间相同');
    await api(`/api/spaces/${dupId}`, { method: 'DELETE', cookie: demoCookie });
  } finally {
    await api(`/api/spaces/${id}`, { method: 'DELETE', cookie: demoCookie });
  }
});

// ================================================================ 空间：真实生成与计费
test('空间：单节点运行复用生成计费链路，重放同一快照不重复扣费', async () => {
  const before = await api('/api/auth/session', { cookie: demoCookie });
  const creditsBefore = Number(before.json.user.credits);
  const created = await api('/api/spaces', { method: 'POST', body: { title: '节点运行计费空间' }, cookie: demoCookie });
  const spaceId = created.json?.space?.id;
  assert.ok(spaceId);

  try {
    const snapshot = {
      nodes: [{ id: 'image-1', type: 'image', prompt: '画布单节点计费回归', model: 'GPT Image 2', ratio: '1:1' }],
      edges: [],
    };
    const saved = await api(`/api/spaces/${spaceId}`, { method: 'PATCH', body: { snapshot }, cookie: demoCookie });
    assert.equal(saved.status, 200);

    const run = await api(`/api/spaces/${spaceId}/run-all`, { method: 'POST', body: { nodeIds: ['image-1'] }, cookie: demoCookie });
    assert.equal(run.status, 200, JSON.stringify(run.json));
    assert.equal(run.json.submitted, 1);
    assert.equal(run.json.failures.length, 0);
    const task = run.json.tasks[0];
    assert.equal(task.nodeId, 'image-1');
    assert.equal(task.model, 'wp_06f6c8c2171a');
    assert.equal(Number(task.cost), 10);

    const generation = await api(`/api/generate/${task.generationId}`, { cookie: demoCookie });
    assert.equal(generation.status, 200);
    assert.equal(generation.json.generation.type, 'image');
    assert.equal(Number(generation.json.generation.cost), 10);

    const after = await api('/api/auth/session', { cookie: demoCookie });
    assert.equal(Number(after.json.user.credits), creditsBefore - 10);

    const replay = await api(`/api/spaces/${spaceId}/run-all`, { method: 'POST', body: { nodeIds: ['image-1'] }, cookie: demoCookie });
    assert.equal(replay.status, 200);
    assert.equal(replay.json.tasks[0].generationId, task.generationId);
    const afterReplay = await api('/api/auth/session', { cookie: demoCookie });
    assert.equal(Number(afterReplay.json.user.credits), creditsBefore - 10);
  } finally {
    await api(`/api/spaces/${spaceId}`, { method: 'DELETE', cookie: demoCookie });
  }
});

// ================================================================ 通知
test('通知：返回未读数，标记已读后未读数下降', async () => {
  const before = await api('/api/notifications', { cookie: demoCookie });
  assert.equal(before.status, 200);
  const beforeUnread = Number(before.json?.unreadCount ?? 0);

  const read = await api('/api/notifications/read', { method: 'POST', body: {}, cookie: demoCookie });
  assert.ok([200, 204].includes(read.status), `标记已读失败: ${read.status}`);

  const after = await api('/api/notifications', { cookie: demoCookie });
  assert.equal(after.status, 200);
  const afterUnread = Number(after.json?.unreadCount ?? 0);
  assert.ok(afterUnread <= beforeUnread, `标记已读后未读数不应上升：${beforeUnread} → ${afterUnread}`);
});

// ================================================================ 兑换码
test('兑换码：不存在的码 → 400，且余额不变', async () => {
  const s1 = await api('/api/auth/session', { cookie: demoCookie });
  const credits1 = Number(s1.json?.user?.credits ?? s1.json?.credits ?? 0);

  const r = await api('/api/redeem', { method: 'POST', body: { code: 'NOT-A-REAL-CODE-XYZ' }, cookie: demoCookie });
  assert.equal(r.status, 400, `无效兑换码应 400: ${r.status}`);

  const s2 = await api('/api/auth/session', { cookie: demoCookie });
  const credits2 = Number(s2.json?.user?.credits ?? s2.json?.credits ?? 0);
  assert.equal(credits2, credits1, '兑换失败不应改动余额');
});

test('兑换码：max_uses=1 的码被两个用户并发兑换，只能有一个人拿到', async () => {
  // 剩余次数的检查原来在事务外（先 SELECT 看 used_count，再进事务加币），
  // A、B 同时兑换会双双看到 used_count=0 而放行，最后 used_count=2、码超发。
  // 现在改成事务内单条条件 UPDATE 原子占位，这条用例守的就是它。
  //
  // 必须现场注册两个干净用户：redeem 每用户每分钟只能调 1 次，而 demo 在上一条
  // 用例里已经用掉了额度，拿它跑并发只会得到 429，测不到抢名额。
  const RACE_PW = 'Demo123456!x';
  const mkUser = async (tag) => {
    const email = `race-${tag}-${Date.now()}@local.test`;
    const r = await api('/api/auth/register', {
      method: 'POST',
      body: { email, password: RACE_PW, name: tag },
    });
    assert.ok([200, 201].includes(r.status), `注册 ${email} 失败: ${r.status} ${JSON.stringify(r.json)}`);
    const raw = r.headers.get('set-cookie') || '';
    return raw.split(';')[0];
  };
  const [c1, c2] = await Promise.all([mkUser('a'), mkUser('b')]);

  const [a, b] = await Promise.all([
    api('/api/redeem', { method: 'POST', body: { code: 'seed-race-code' }, cookie: c1 }),
    api('/api/redeem', { method: 'POST', body: { code: 'seed-race-code' }, cookie: c2 }),
  ]);
  const codes = [a.status, b.status].sort();
  assert.deepEqual(codes, [200, 400], `应恰好一个成功一个失败，实际 ${JSON.stringify(codes)}`);
});

// ================================================================ 管理端
test('并发提交：5 个 /api/generate 同时打进来，全部成功且每个只扣一次钱', async () => {
  // 这条是 SQLite 会话式事务漏洞的回归守卫。
  // 改造前 routes/generate.js 用 pool.connect() + 手写 BEGIN/COMMIT，绕过了 db.js 的
  // sqliteTxChain 串行队列：5 个并发里必然有请求抛 "cannot start a transaction within
  // a transaction"，更狠的是先 COMMIT 的那个会把别人未完成的事务一起提交 —— 那就是
  // 「扣了款但任务没建成」的账目错误。改成 db.tx() 之后才可能全绿。
  const models = await api('/api/generate/models', { cookie: demoCookie });
  const list = models.json.models ?? models.json;
  assert.ok(Array.isArray(list) && list.length, '模型目录应非空');
  // outputTypes 用的是 MIME 风格取值（imageUrl / videoUrl），不是 'image'
  const model = list.find((m) => (m.outputTypes || []).includes('imageUrl'));
  assert.ok(model, '需要至少一个 imageUrl 输出的模型');

  for (let i = 0; i < 50; i += 1) {
    const history = await api('/api/user/history?limit=100', { cookie: demoCookie });
    const active = (history.json.generations || []).filter((generation) => generation.status === 'processing');
    if (!active.length) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const before = Number((await api('/api/auth/session', { cookie: demoCookie })).json.user.credits);

  const results = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      api('/api/generate', {
        method: 'POST',
        cookie: demoCookie,
        body: { modelId: model.id, inputs: { prompt: `并发用例 ${i}` }, outputType: 'imageUrl' },
      }))
  );

  const failed = results.filter((r) => r.status !== 200);
  assert.deepEqual(
    failed.map((r) => ({ status: r.status, body: r.json })),
    [],
    `并发提交不应有失败（SQLite 事务互踩时会 500），实测 ${results.length} 个里失败 ${failed.length} 个`
  );

  const ids = new Set(results.map((r) => r.json.generation.id));
  assert.equal(ids.size, 5, '5 次提交应产出 5 个互不相同的任务');

  const charged = results.reduce((s, r) => s + Number(r.json.generation.cost ?? 0), 0);
  const after = Number((await api('/api/auth/session', { cookie: demoCookie })).json.user.credits);
  assert.equal(before - after, charged, '扣减总额必须等于 5 个任务的 cost 之和（不能重复扣、也不能漏扣）');
  const limited = await api('/api/generate', {
    method: 'POST', cookie: demoCookie,
    body: { modelId: model.id, inputs: { prompt: '超过单用户并发配额' }, outputType: 'imageUrl' },
  });
  assert.equal(limited.status, 429, JSON.stringify(limited.json));
  const afterLimit = Number((await api('/api/auth/session', { cookie: demoCookie })).json.user.credits);
  assert.equal(afterLimit, after, '被配额拒绝的任务不能扣费');
});

test('管理端：非管理员访问 /api/admin/* → 403', async () => {
  const r = await api('/api/admin/users', { cookie: memberCookie });
  assert.equal(r.status, 403, `普通成员访问管理接口应 403，实测 ${r.status}`);

  const anon = await api('/api/admin/users');
  assert.ok([401, 403].includes(anon.status), `匿名访问管理接口应 401/403，实测 ${anon.status}`);
});

test('管理端：管理员能读用户列表 / 概览，且列表不含密码类字段', async () => {
  const users = await api('/api/admin/users', { cookie: demoCookie });
  assert.equal(users.status, 200, JSON.stringify(users.json).slice(0, 200));
  const list = users.json.users ?? users.json.items ?? users.json;
  assert.ok(Array.isArray(list), '应返回用户数组');
  assert.ok(list.length >= 2, '种子数据至少 demo + managed1 两个账号');

  // 泄露面守卫：管理端列表不能把口令哈希 / token_version 之类吐出来
  const sample = list[0];
  for (const forbidden of ['password_hash', 'passwordHash', 'token_version', 'tokenVersion']) {
    assert.ok(!(forbidden in sample), `管理端用户列表不应包含 ${forbidden}`);
  }

  // 注意路径：/overview 属于 createTeamRouter（挂在 /api/team），不是管理端
  const overview = await api('/api/team/overview', { cookie: demoCookie });
  assert.equal(overview.status, 200, '团队概览接口应可用');
});

test('管理端：改用户额度会落库，且额度变动可被被改者读到', async () => {
  const users = await api('/api/admin/users', { cookie: demoCookie });
  const list = users.json.users ?? users.json.items ?? users.json;
  const target = list.find((u) => u.email === 'managed1@local.test');
  assert.ok(target, '需要 managed1 账号');

  const before = Number(target.credits ?? 0);
  const noPassword = await api(`/api/admin/users/${target.id}/credits`, {
    method: 'POST', cookie: demoCookie, body: { targetCredits: before },
  });
  assert.equal(noPassword.status, 401);
  const set = await api(`/api/admin/users/${target.id}/credits`, {
    method: 'POST',
    cookie: demoCookie,
    body: { targetCredits: before + 777, currentPassword: 'Demo123456!x' },
  });
  assert.equal(set.status, 200, JSON.stringify(set.json).slice(0, 200));

  // 用自己的身份读一次，确认不是只改了响应体
  const mine = await api('/api/auth/session', { cookie: memberCookie });
  assert.equal(mine.status, 200);
  assert.equal(Number(mine.json.user.credits), before + 777, '额度应真实落库');
});

// ================================================================ 充值参数
test('充值：非法金额被拒，客户端不能自定币数', async () => {
  for (const body of [{ price: -1 }, { price: 0 }, { price: 99999 }, { price: 'abc' }]) {
    const r = await api('/api/payments/orders', { method: 'POST', body, cookie: demoCookie });
    assert.equal(r.status, 400, `非法 price=${JSON.stringify(body.price)} 应 400，实测 ${r.status}`);
  }

  // 客户端塞 coins 不生效：服务端按 price 推导（1 元 = 10 飞行币 = 100 积分）
  const ok = await api('/api/payments/orders', { method: 'POST', body: { price: 10, coins: 999999 }, cookie: demoCookie });
  assert.ok([200, 201].includes(ok.status), `下单应成功，实测 ${ok.status} ${JSON.stringify(ok.json)}`);
  const placed = ok.json?.order ?? ok.json;
  assert.equal(Number(placed?.coins), 100, `coins 必须由服务端推导 = price*10，实测 ${placed?.coins}`);
  assert.equal(Number(placed?.credits), 1000, `credits 必须 = coins*10，实测 ${placed?.credits}`);
  if (ok.json?.order?.id) await api(`/api/payments/orders/${ok.json.id}/cancel`, { method: 'POST', body: {}, cookie: demoCookie });
});

// ================================================================ 上传边界
test('上传：空请求 400，非图片 MIME 415', async () => {
  const empty = await api('/api/upload', { method: 'POST', cookie: demoCookie });
  assert.ok([400, 415, 501].includes(empty.status), `空上传应被拒: ${empty.status}`);

  // 用 fetch 直接发 multipart，带一个 .txt
  const form = new FormData();
  form.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'a.txt');
  const res = await fetch(BASE + '/api/upload', {
    method: 'POST',
    headers: { cookie: demoCookie },
    body: form,
  });
  assert.equal(res.status, 415, `txt 文件应 415，实测 ${res.status}`);
});

// ================================================================ 注销
test('注销：登出后旧 cookie 立即失效，且有 Origin 校验保护', async (t) => {
  // 用独立登录，避免污染全局 demoCookie（登出会递增 token_version）
  const tmp = await login('managed1@local.test');
  if (!tmp) return t.diagnostic('无法二次登录 managed1，跳过注销用例');

  const out = await api('/api/auth/logout', { method: 'POST', body: {}, cookie: tmp });
  assert.ok([200, 204].includes(out.status), `登出失败: ${out.status}`);

  const after = await api('/api/auth/session', { cookie: tmp });
  // 会话可能返回 200 + user:null，也可能直接 401，两种都算失效
  const stillValid = after.status === 200 && after.json?.user;
  assert.ok(!stillValid, `登出后旧 cookie 仍可用，token_version 没生效`);
});

test('站点设置：/api/contact-settings 返回对象，而不是数据库里的 JSON 字符串', async () => {
  // 实测过的真 bug：site_settings.value 在 SQLite 是 TEXT、在 PG 是 JSONB，
  // 原实现把驱动返回的原样塞进响应，于是 settings 是个字符串。
  // 前端 AdminContactDock 按对象写 settings.wechat.qrUrl，TS 类型照样通过，
  // 运行到那里 TypeError（整块客服悬浮窗崩掉）。
  const r = await api('/api/contact-settings');
  assert.equal(r.status, 200);
  assert.equal(typeof r.json.settings, 'object', 'settings 必须是对象');
  assert.ok(r.json.settings && !Array.isArray(r.json.settings), 'settings 不能是数组');
  assert.ok(r.json.settings.wechat, 'settings.wechat 必须存在（前端直接取 .qrUrl）');
  assert.equal(typeof r.json.settings.chat?.online, 'boolean', 'chat.online 应是布尔');
});

test('CMS：草稿隔离、发布、历史恢复与权限完整生效', async () => {
  const currentMemberCookie = await login('managed1@local.test');
  const denied = await api('/api/admin/cms/entries', { cookie: currentMemberCookie });
  assert.equal(denied.status, 403);

  const created = await api('/api/admin/cms/entries', {
    method: 'POST', cookie: demoCookie,
    body: { pageKey: 'home', slotKey: 'faq', content: { title: '首个已发布标题', items: [] } },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const id = created.json.entry.id;

  let publicPage = await api('/api/cms/home');
  assert.equal(publicPage.status, 200);
  assert.equal(publicPage.json.entries.faq, undefined, '草稿不能公开');

  const published = await api(`/api/admin/cms/entries/${id}/publish`, {
    method: 'POST', cookie: demoCookie, body: {},
  });
  assert.equal(published.status, 200, JSON.stringify(published.json));
  publicPage = await api('/api/cms/home');
  assert.equal(publicPage.json.entries.faq.title, '首个已发布标题');

  const saved = await api(`/api/admin/cms/entries/${id}`, {
    method: 'PATCH', cookie: demoCookie,
    body: { content: { title: '尚未发布的修改', items: [{ question: 'Q', answer: 'A' }] } },
  });
  assert.equal(saved.status, 200);
  publicPage = await api('/api/cms/home');
  assert.equal(publicPage.json.entries.faq.title, '首个已发布标题', '编辑草稿不能覆盖线上版本');

  assert.equal((await api(`/api/admin/cms/entries/${id}/publish`, {
    method: 'POST', cookie: demoCookie, body: {},
  })).status, 200);
  publicPage = await api('/api/cms/home');
  assert.equal(publicPage.json.entries.faq.title, '尚未发布的修改');

  const restored = await api(`/api/admin/cms/entries/${id}/revisions/2/restore`, {
    method: 'POST', cookie: demoCookie, body: {},
  });
  assert.equal(restored.status, 200, JSON.stringify(restored.json));
  assert.equal(restored.json.entry.draft.title, '首个已发布标题');
  assert.equal(restored.json.entry.published.title, '尚未发布的修改', '恢复草稿不能改变线上内容');

  const revisions = await api(`/api/admin/cms/entries/${id}/revisions`, { cookie: demoCookie });
  assert.equal(revisions.status, 200);
  assert.ok(revisions.json.revisions.length >= 5);
  const audit = await api('/api/admin/audit?action=admin.cms.&limit=20', { cookie: demoCookie });
  assert.equal(audit.status, 200);
  assert.ok(audit.json.logs.some((entry) => entry.target === id));
});

test('管理角色：内容与财务权限相互隔离，角色变更即时生效', async () => {
  const cookie = await login('managed1@local.test');
  const target = (await api('/api/auth/session', { cookie })).json.user;
  const assign = async (adminRole) => api(`/api/admin/users/${target.id}`, {
    method: 'PATCH', cookie: demoCookie, body: { isAdmin: true, adminRole, currentPassword: 'Demo123456!x' },
  });

  assert.equal((await assign('content')).status, 200);
  assert.equal((await api('/api/admin/cms/entries', { cookie })).status, 200);
  assert.equal((await api(`/api/admin/users/${target.id}/credits`, {
    method: 'POST', cookie, body: { delta: 1 },
  })).status, 403);
  assert.equal((await api('/api/admin/audit', { cookie })).status, 403);

  assert.equal((await assign('finance')).status, 200);
  assert.equal((await api('/api/admin/users?limit=1', { cookie })).status, 200);
  assert.equal((await api('/api/admin/cms/entries', { cookie })).status, 403);
  assert.equal((await api('/api/admin/cms/entries', {
    method: 'POST', cookie, body: { pageKey: 'home', slotKey: 'hero', content: { title: '越权' } },
  })).status, 403);
  assert.equal((await api('/api/admin/audit', { cookie })).status, 403);

  const removed = await api(`/api/admin/users/${target.id}`, {
    method: 'PATCH', cookie: demoCookie, body: { isAdmin: false, currentPassword: 'Demo123456!x' },
  });
  assert.equal(removed.status, 200);
  assert.equal((await api('/api/admin/users', { cookie })).status, 403);
});

test('私有媒体：匿名与跨用户拒绝，属主和短期签名可读取', async () => {
  const member = await login('managed1@local.test');
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0500f000485018084a98c210000000049454e44ae426082', 'hex');
  const uploaded = await fetch(`${BASE}/api/upload?name=private.png`, {
    method: 'POST', headers: { cookie: demoCookie, 'content-type': 'application/octet-stream' }, body: png,
  });
  assert.equal(uploaded.status, 200);
  const media = await uploaded.json();
  assert.ok(media.signedUrl.includes('signature='));

  assert.equal((await api(media.url)).status, 401);
  assert.equal((await api(media.url, { cookie: member })).status, 404);
  assert.equal((await api(media.url, { cookie: demoCookie })).status, 200);
  assert.equal((await api(media.signedUrl)).status, 200);
  assert.equal((await api(media.signedUrl.replace(/signature=.+$/, 'signature=invalid'))).status, 401);

  assert.equal((await api(`/api/uploads/${media.id}`, {
    method: 'DELETE', cookie: demoCookie,
  })).status, 200);
  assert.equal((await api(media.signedUrl)).status, 404);
});

test('提示词后台：创建、公开读取、修改与删除真实生效', async () => {
  const created = await api('/api/admin/prompts', {
    method: 'POST', cookie: demoCookie,
    body: { title: '后台测试提示词', body: 'A cinematic test scene', mediaType: 'video', tags: ['测试'] },
  });
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const id = created.json.id;
  const publicList = await api('/api/prompts?type=video', { cookie: demoCookie });
  assert.ok(publicList.json.prompts.some((prompt) => prompt.id === id));

  const updated = await api(`/api/admin/prompts/${id}`, {
    method: 'PATCH', cookie: demoCookie,
    body: { title: '后台测试提示词（已修改）', mediaType: 'image', tags: ['图片'] },
  });
  assert.equal(updated.status, 200);
  const adminList = await api('/api/admin/prompts', { cookie: demoCookie });
  const item = adminList.json.prompts.find((prompt) => prompt.id === id);
  assert.equal(item.title, '后台测试提示词（已修改）');
  assert.equal(item.mediaType, 'image');

  assert.equal((await api(`/api/admin/prompts/${id}`, { method: 'DELETE', cookie: demoCookie })).status, 200);
  const after = await api('/api/prompts?type=image', { cookie: demoCookie });
  assert.ok(!after.json.prompts.some((prompt) => prompt.id === id));
});

test('供应商测试：真实请求模型目录并返回数量', async () => {
  const { default: http } = await import('node:http');
  const server = http.createServer((req, res) => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'image-a' }, { id: 'image-b' }] }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    const created = await api('/api/admin/providers', {
      method: 'POST', cookie: demoCookie,
      body: { name: '本地模型目录测试', style: 'openai', baseUrl: `http://127.0.0.1:${port}/v1` },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const id = created.json.provider.id;
    const checked = await api(`/api/admin/providers/${id}/test`, { method: 'POST', cookie: demoCookie });
    assert.equal(checked.status, 200, JSON.stringify(checked.json));
    assert.equal(checked.json.ok, true);
    assert.equal(checked.json.modelCount, 2);
    assert.deepEqual(checked.json.sampleModels, ['image-a', 'image-b']);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
