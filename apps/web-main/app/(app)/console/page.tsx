import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { resolveSession } from '@/lib/server-data';

/**
 * /console（线上是管理台路径）
 *
 * 线上行为：这个路径**只对管理员开放**；用普通账号访问时，服务端应答之后直接把访客送
 * 回营销首页（我们抓到的渲染就是首页 hero，路由完全没有应用外壳）。
 *
 * 复刻行为：
 *   - **管理员** → 送去真正的管理台 `/admin`（线上这一域对普通账号全 403，
 *     我们没有管理员账号可观测，因此管理台按等价业务逻辑构建在 `/admin`）；
 *   - 其它人 → 与线上一致，回营销首页。
 *
 * 注：`components/pages/ConsoleContent.tsx` 是当时用普通账号抓到的 `/console` 渲染，
 * 内容与营销首页重复，仅作留档，不再由此路由渲染。
 */
export const dynamic = 'force-dynamic';

export default async function ConsolePage() {
  const session = await resolveSession((await cookies()).toString());
  if (session.user?.isAdmin) redirect('/admin');
  redirect('/');
}
