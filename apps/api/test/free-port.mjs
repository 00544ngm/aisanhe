import net from 'node:net';

/**
 * 找一个当前空闲的本地端口。
 *
 * 为什么不用写死的 3299 / 3295：那些端口在开发机上经常被上一次崩掉的测试进程、
 * 或另一份并发跑的测试占着，于是「第一次绿、之后必红」，还留下监听进程当孤儿
 * （第七轮审核实测 P1F0/P0F1/P0F1）。
 *
 * listen(0) 让内核分配，拿到号再关掉，紧接着用这个号。中间有极小的 TOCTOU 窗口，
 * 但远好于固定端口 —— 本仓库的测试是串行跑的，不存在自己跟自己抢。
 */
export function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}
