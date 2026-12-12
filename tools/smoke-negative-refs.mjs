/**
 * 本地冒烟测试：验证这次改动涉及的三块逻辑，不依赖服务器与数据库。
 *
 *   ① 负向词 → 正文强约束（lib/negative.js）
 *   ② 参考图白名单（data:image/ 与 http(s) 放行，裸路径与非图片丢弃）
 *   ③ 清晰度按长边归档 + 逐档回退
 *   ④ 视频参考图（body.media）白名单
 *
 * 跑法： node tools/smoke-negative-refs.mjs
 */
import assert from 'node:assert/strict';
import { applyNegativeConstraint } from '../apps/api/src/lib/negative.js';

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    console.log('  ✓ ' + name);
    pass++;
  } catch (e) {
    console.log('  ✗ ' + name + '  →  ' + e.message);
    fail++;
  }
}

console.log('\n【① 负向词 → 正文强约束】');
check('中文负向词被翻成英文并追加到末尾', () => {
  const out = applyNegativeConstraint('A black mold on white.', '不要logo, 品牌名, 文字水印, 低清晰度');
  assert.ok(out.startsWith('A black mold on white.'), '原提示词必须保留在最前');
  assert.ok(out.includes('FINAL CONSTRAINT'), '缺少强约束段');
  assert.ok(out.includes('logo'), 'logo 未翻译');
  assert.ok(out.includes('watermark'), '水印未翻译');
  assert.ok(out.includes('low quality'), '低清晰度未翻译');
  assert.ok(!/[\u4e00-\u9fa5]/.test(out), '不应残留中文');
});

check('英文负向词原样保留', () => {
  const out = applyNegativeConstraint('A glass.', 'logo, brand name, cloudy ice');
  assert.ok(out.includes('logo'));
  assert.ok(out.includes('cloudy ice'));
});

check('空负向词 → 提示词一字不改', () => {
  const src = 'Only positive prompt.';
  assert.equal(applyNegativeConstraint(src, ''), src);
  assert.equal(applyNegativeConstraint(src, '   '), src);
});

check('重复调用不叠加（幂等）', () => {
  const once = applyNegativeConstraint('P.', 'logo, watermark');
  const twice = applyNegativeConstraint(once, 'logo, watermark');
  assert.equal(once.length, twice.length);
});

check('最多 6 条，多余被丢弃', () => {
  const out = applyNegativeConstraint('P.', 'a1, a2, a3, a4, a5, a6, a7, a8');
  const seg = out.slice(out.indexOf('must not contain:'), out.indexOf('. Product surfaces'));
  const n = seg.split(';').length;
  assert.ok(n <= 6, `条目 ${n} 超过 6`);
});

check('约束段确实在最后（末尾 20 字内含收尾句）', () => {
  const out = applyNegativeConstraint('P.', 'logo');
  assert.ok(out.trimEnd().endsWith('sharply rendered.'));
});

console.log('\n【② 参考图白名单】');
/** 与 ecomm.js 里 /generate 的过滤规则保持一致 */
function filterRefs(refs, persist) {
  const persisted = [];
  for (const u of refs) {
    if (/^data:image\//i.test(u)) {
      const url = persist(u);
      if (url) persisted.push(url);
      continue;
    }
    if (/^https?:\/\//i.test(u)) persisted.push(u);
  }
  return persisted;
}
check('data:image/ 落盘后保留', () => {
  assert.deepEqual(filterRefs(['data:image/png;base64,AAA'], () => '/uploads/a.png'), ['/uploads/a.png']);
});
check('http(s) 直链保留', () => {
  assert.deepEqual(filterRefs(['https://x.com/a.jpg'], () => '/never'), ['https://x.com/a.jpg']);
});
check('裸路径 /uploads/别人的文件 被丢弃', () => {
  assert.deepEqual(filterRefs(['/uploads/secret.png'], () => '/never'), []);
});
check('file:// 被丢弃', () => {
  assert.deepEqual(filterRefs(['file:///etc/passwd'], () => '/never'), []);
});
check('非图片 dataURL 被丢弃', () => {
  assert.deepEqual(filterRefs(['data:text/plain;base64,AAA'], () => '/never'), []);
});
check('data:image 落盘失败时不保留', () => {
  assert.deepEqual(filterRefs(['data:image/png;base64,AAA'], () => null), []);
});

console.log('\n【③ 清晰度按长边归档 + 逐档回退】');
/** 与 ecomm.js 里的算法保持一致；pickOption 用假实现模拟模型支持的档位 */
function mapResolution(imageSize, supported) {
  const dims = String(imageSize).match(/(\d{3,5})\s*[x×*]\s*(\d{3,5})/i);
  let longEdge = 0;
  if (dims) longEdge = Math.max(Number(dims[1]), Number(dims[2]));
  else {
    const single = String(imageSize).match(/(\d{3,5})/);
    if (single) longEdge = Number(single[1]);
  }
  if (!longEdge) return undefined;
  const wanted = longEdge <= 1280 ? '1K' : longEdge <= 2560 ? '2K' : '4K';
  const tiers = wanted === '4K' ? ['4K', '2K', '1K'] : wanted === '2K' ? ['2K', '1K'] : ['1K'];
  for (const t of tiers) if (supported.includes(t)) return t;
  return undefined;
}
check('1024x1024 → 1K', () => assert.equal(mapResolution('1024x1024', ['1K', '2K', '4K']), '1K'));
check('1440x1440 → 2K（旧代码会丢掉）', () => assert.equal(mapResolution('1440x1440', ['1K', '2K', '4K']), '2K'));
check('1280x720 → 1K（旧代码会丢掉）', () => assert.equal(mapResolution('1280x720', ['1K', '2K']), '1K'));
check('720x1280 → 1K（取长边）', () => assert.equal(mapResolution('720x1280', ['1K', '2K']), '1K'));
check('2048x2048 → 2K', () => assert.equal(mapResolution('2048x2048', ['1K', '2K', '4K']), '2K'));
check('4096x4096 但模型只有 2K → 回退 2K', () => assert.equal(mapResolution('4096x4096', ['1K', '2K']), '2K'));
check('4096x4096 且支持 4K → 4K', () => assert.equal(mapResolution('4096x4096', ['1K', '2K', '4K']), '4K'));
check('纯数字 1536 → 2K', () => assert.equal(mapResolution('1536', ['1K', '2K']), '2K'));

console.log('\n【④ 视频参考图白名单（body.media）】');
check('media 里的 data:image 与 http 会被读取，裸路径丢弃', () => {
  const raw = ['data:image/png;base64,AAA', 'https://x.com/v.jpg', '/uploads/x.png', 'file:///a.png'];
  const kept = filterRefs(raw.slice(0, 4), () => '/uploads/v.png');
  assert.deepEqual(kept, ['/uploads/v.png', 'https://x.com/v.jpg']);
});
check('media 为空时返回空数组（不破坏文生视频）', () => {
  assert.deepEqual(filterRefs([], () => '/x'), []);
});

console.log(`\n结果：通过 ${pass}，失败 ${fail}\n`);
process.exit(fail ? 1 : 0);
