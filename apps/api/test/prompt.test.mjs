/**
 * 提示词增强器的单元测试（纯函数，不需要起服务）
 *
 * 存在的理由：这个接口收 2 积分。此前它返回的是一个与输入无关的常量串，
 * 没有任何测试——所以「收钱但没干活」这件事在回归里完全不可见。
 * 下面每条断言都在守一个「对得起定价」的性质。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizePrompt } from '../src/lib/prompt.js';

test('输出必须随输入变化，不能是常量串', () => {
  const a = optimizePrompt('一只橘猫坐在窗台上').prompt;
  const b = optimizePrompt('雪山日出，广角航拍').prompt;
  assert.notEqual(a, b);
  assert.ok(a.includes('一只橘猫'), '原文必须保留');
  assert.ok(b.includes('雪山日出'), '原文必须保留');
});

test('已写过的要素不重复堆叠', () => {
  const r = optimizePrompt('a cat on a windowsill, soft natural light, centered composition');
  assert.ok(!r.added.includes('soft natural light'), '光线已写，不该再补');
  assert.ok(!r.added.includes('centered composition'), '构图已写，不该再补');
  assert.deepEqual(r.skipped.sort(), ['composition', 'light']);
});

test('空要素的提示词会被补齐四项基础要素', () => {
  const r = optimizePrompt('一只猫');
  assert.equal(r.added.length, 4);
  assert.deepEqual(r.skipped, []);
});

test('视频与图片补的是不同的要素', () => {
  const img = optimizePrompt('城市夜景').added.join(',');
  const vid = optimizePrompt('城市夜景', { target: 'video' }).added.join(',');
  assert.notEqual(img, vid);
  assert.match(vid, /camera push-in|cinematic|motion/i, '视频要补运镜或运动');
  assert.doesNotMatch(img, /push-in/i, '静态图不该出现运镜');
});

test('用户自带负面词时不追加默认负面词', () => {
  const withNeg = optimizePrompt('a cat, negative: blurry, ugly').prompt;
  assert.equal(withNeg.match(/negative\s*:/g).length, 1, '只能有一段 negative');
  const withoutNeg = optimizePrompt('a cat').prompt;
  assert.match(withoutNeg, /^[\s\S]*negative:\s/i);
});

test('中文分隔符会被归一化，重复短语被去掉', () => {
  const r = optimizePrompt('一只猫，窗台、一只猫；阳光');
  assert.ok(!r.prompt.includes('，'), '中文逗号应被替换');
  assert.ok(!r.prompt.includes('、'), '顿号应被替换');
  const catCount = (r.prompt.match(/一只猫/g) || []).length;
  assert.equal(catCount, 1, '重复短语应去重');
});

test('超长提示词不超上限，且优先保留用户原文', () => {
  const long = '细节'.repeat(600); // 1200 字符
  const r = optimizePrompt(long, { maxChars: 300 });
  assert.ok(r.prompt.length <= 300, `实际 ${r.prompt.length} 超过 300`);
  assert.ok(r.prompt.startsWith('细节'), '原文必须在最前面');
});

test('空输入不抛错，返回补齐后的提示词', () => {
  for (const v of ['', '   ', null, undefined, 0]) {
    const r = optimizePrompt(v);
    assert.ok(r.prompt.length > 0, `输入 ${JSON.stringify(v)} 应返回非空结果`);
    assert.equal(r.added.length, 4);
  }
});
