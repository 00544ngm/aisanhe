import { cookies } from 'next/headers';
import { backendGet, resolveSession } from '@/lib/server-data';
import { ApiAccessContent } from '@/components/pages/ApiAccessContent';
import { ApiKeysInteractive } from '@/components/pages/ApiKeysInteractive';

/**
 * /api-access
 *
 * Layout converted from the captured hydrated DOM of the live route
 * (`recon/dom_raw/api-access.html`). `ApiKeysInteractive` restores the
 * 创建 API Key flow captured in its expanded state
 * (`recon/captures/d_apiaccess_newkey.html`) and posts to the replica's
 * inferred `/api/keys` stub.
 */
export const dynamic = 'force-dynamic';

export default async function Page() {
  const cookieStore = await cookies();
  const jar = cookieStore.toString();
  const session = await resolveSession(jar);
  const keys = await backendGet<{ keys: any[] }>('/api/keys', jar);
  const apps = await backendGet<{ applications: any[] }>('/api/team/applications', jar);

  return (
    <>
      <ApiAccessContent
        keys={keys?.keys ?? []}
        applications={apps?.applications ?? []}
        userName={session.user?.name}
        userEmail={session.user?.email}
        balance={Math.round(((session.user?.credits ?? 0) / 10) * 10) / 10}
      />
      <ApiKeysInteractive />
    </>
  );
}
