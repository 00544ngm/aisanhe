import { cookies } from 'next/headers';
import { resolveSession, backendGet } from '@/lib/server-data';
import { SettingsContent } from '@/components/pages/SettingsContent';
import { SettingsInteractive } from '@/components/pages/SettingsInteractive';
import { SettingsProfileSave } from '@/components/pages/SettingsProfileSave';
import { SettingsSecurity } from '@/components/pages/SettingsSecurity';

/**
 * /settings
 *
 * Layout converted from the captured hydrated DOM of the live route
 * (`recon/dom_raw/settings.html`). `SettingsInteractive` restores the toggles
 * and the service toasts captured in their clicked states
 * (`recon/captures/d_settings_{2fa,configure}.html`).
 */
export default async function Page() {
  const cookieStore = await cookies();
  const session = await resolveSession(cookieStore.toString());
  const logins = session.user
    ? ((await backendGet<{ logins: any[] }>('/api/user/security/logins', cookieStore.toString()))?.logins ?? [])
    : [];

  return (
    <>
      <SettingsContent
        userName={session.user?.name}
        userEmail={session.user?.email}
        userAvatar={(session.user as any)?.avatar}
        phone={(session.user as any)?.phone}
        isManagedMember={!!(session.user as any)?.isManagedMember}
      />
      <SettingsInteractive />
      <SettingsProfileSave />
      <SettingsSecurity initialLogins={logins} />
    </>
  );
}
