/**
 * SSRF 防护单测（纯函数，不启服务、不联网）
 *
 * 背景：第六轮独立审核用 [::ffff:127.0.0.1] 与 [::ffff:a9fe:a9fe]
 * （= 169.254.169.254，云元数据服务）端到端打穿了旧的 isForbiddenIp ——
 * 旧实现只比对 '::1' / 'fe80*' / 'fc*' / 'fd*' / '::' 五个字面前缀，
 * 而 IPv4-mapped IPv6 与完全展开形式的回环地址都长着别的样子。
 *
 * 这组用例把「所有已知内网/回环/元数据写法」钉死，防止前缀式实现回潮。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isForbiddenIp, assertPublicUrl } from '../src/v1-media.js';
import fsx from 'node:fs';
import pathx from 'node:path';

test('IPv4：内网 / 回环 / 元数据 / 保留段一律禁止', () => {
  const forbidden = [
    '127.0.0.1', '127.1.2.3', '10.0.0.1', '10.255.255.255', '0.0.0.0', '0.1.2.3',
    '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254',
    '100.64.0.1', '100.127.255.255', '224.0.0.1', '239.255.255.255', '255.255.255.255',
  ];
  for (const ip of forbidden) assert.equal(isForbiddenIp(ip), true, `${ip} 应被拒绝`);
});

test('IPv4：公网地址放行（边界值不能误伤）', () => {
  const allowed = [
    '8.8.8.8', '1.1.1.1', '9.9.9.9',
    '172.15.0.1', '172.32.0.1', // 172.16/12 的紧邻两侧
    '192.167.0.1', '192.169.0.1', // 192.168/16 的紧邻两侧
    '100.63.0.1', '100.128.0.1', // 100.64/10 的紧邻两侧
    '169.253.0.1', '169.255.0.1', // 169.254/16 的紧邻两侧
    '11.0.0.1', '126.0.0.1', '128.0.0.1',
  ];
  for (const ip of allowed) assert.equal(isForbiddenIp(ip), false, `${ip} 应放行`);
});

test('IPv6：回环的三种写法都要拦住', () => {
  assert.equal(isForbiddenIp('::1'), true);
  assert.equal(isForbiddenIp('0:0:0:0:0:0:0:1'), true, '完全展开形式的回环');
  assert.equal(isForbiddenIp('0000:0000:0000:0000:0000:0000:0000:0001'), true);
  assert.equal(isForbiddenIp('::'), true);
});

test('IPv6：IPv4-mapped 必须拆出内嵌 IPv4 再判（第六轮打穿点）', () => {
  // 点分十进制写法
  assert.equal(isForbiddenIp('::ffff:127.0.0.1'), true);
  assert.equal(isForbiddenIp('::ffff:169.254.169.254'), true);
  assert.equal(isForbiddenIp('::ffff:10.0.0.1'), true);
  // 十六进制写法 —— 与上面完全等价，只是长得不一样
  assert.equal(isForbiddenIp('::ffff:7f00:1'), true, '::ffff:7f00:1 就是 127.0.0.1');
  assert.equal(isForbiddenIp('::ffff:a9fe:a9fe'), true, '::ffff:a9fe:a9fe 就是 169.254.169.254');
  assert.equal(isForbiddenIp('::ffff:0a00:1'), true);
  // IPv4-compatible（已经废弃但解析器仍认）
  assert.equal(isForbiddenIp('::127.0.0.1'), true);
  // 公网的 mapped 地址应放行
  assert.equal(isForbiddenIp('::ffff:8.8.8.8'), false);
  assert.equal(isForbiddenIp('::ffff:808:808'), false);
});

test('IPv6：link-local / unique-local / multicast 全覆盖', () => {
  for (const ip of ['fe80::1', 'fe80::', 'fe90::1', 'fea0::1', 'febf::1']) {
    assert.equal(isForbiddenIp(ip), true, `${ip} 属 fe80::/10，应拒绝`);
  }
  for (const ip of ['fc00::1', 'fd12:3456::1', 'fdff::1']) {
    assert.equal(isForbiddenIp(ip), true, `${ip} 属 fc00::/7，应拒绝`);
  }
  for (const ip of ['ff02::1', 'ff00::', 'ffff::1']) {
    assert.equal(isForbiddenIp(ip), true, `${ip} 属 ff00::/8，应拒绝`);
  }
});

test('IPv6：公网地址放行', () => {
  for (const ip of ['2001:4860:4860::8888', '2606:4700:4700::1111', '2400:3200::1']) {
    assert.equal(isForbiddenIp(ip), false, `${ip} 应放行`);
  }
});

test('zone id 与不可解析输入：去掉 zone 再判，解析不了按不可信处理', () => {
  assert.equal(isForbiddenIp('fe80::1%eth0'), true, '带 zone id 的 link-local');
  assert.equal(isForbiddenIp('fe80::1%25eth0'), true);
  assert.equal(isForbiddenIp(''), true);
  assert.equal(isForbiddenIp('not-an-ip'), true);
  assert.equal(isForbiddenIp('999.999.999.999'), true);
  assert.equal(isForbiddenIp('::ffff:999.1.1.1'), true, '内嵌 IPv4 越界视为不可信');
  assert.equal(isForbiddenIp(null), true);
  assert.equal(isForbiddenIp(undefined), true);
});

test('assertPublicUrl：审核用过的绕过写法全部拒绝', async () => {
  const cases = [
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:7f00:1]/',
    'http://[::ffff:a9fe:a9fe]/latest/meta-data/',
    'http://[0:0:0:0:0:0:0:1]/',
    'http://[::1]/',
    'http://[::]/',
    'http://127.0.0.1/',
    'http://127.0.0.1:3200/api/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://localhost/',
    'http://foo.localhost/',
    'file:///etc/passwd',
    'ftp://example.com/x',
    'not a url',
  ];
  for (const url of cases) {
    const r = await assertPublicUrl(url);
    assert.equal(r.ok, false, `${url} 应被拒绝，实际 ${JSON.stringify(r)}`);
  }
});

test('assertPublicUrl：IP 字面量的公网地址不查 DNS 直接放行', async () => {
  const r = await assertPublicUrl('http://8.8.4.4/path');
  assert.equal(r.ok, true);
  assert.equal(r.url.hostname, '8.8.4.4');
});


// SSRF 守卫只能有一份实现。
// 这条静态断言守的是「修一处漏一处」：第六轮修了 v1-media 的 IPv6 展开，
// 但 v1.js 里还留着同型的旧实现，端到端打 [::ffff:127.0.0.1] 仍然通。
test('静态守卫：各模块不再自带 SSRF 判定实现，必须复用 v1-media', () => {
  const srcDir = pathx.join(import.meta.dirname, '..', 'src');
  const offenders = [];
  const walk = (dir) => {
    for (const e of fsx.readdirSync(dir, { withFileTypes: true })) {
      const p = pathx.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      if (pathx.basename(p) === 'v1-media.js') continue;
      const text = fsx.readFileSync(p, 'utf8');
      // 自建判定函数 = 绕开统一守卫
      if (/function\s+isForbiddenIp\b|const\s+isForbiddenIp\s*=/.test(text)) offenders.push(p + ' (自带 isForbiddenIp)');
    }
  };
  walk(srcDir);
  assert.deepEqual(offenders, [], '以下文件自带 SSRF 判定，必须改成从 v1-media.js 引入：\n' + offenders.join('\n'));
});
