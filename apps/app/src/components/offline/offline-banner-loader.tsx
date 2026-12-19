import { OfflineBanner } from "@/components/offline/offline-banner";
import { getOrganizationContext } from "@/lib/organizations";

export async function OfflineBannerLoader() {
  const context = await getOrganizationContext();
  if (!context) return null;

  const { organization, session } = context;

  return (
    <OfflineBanner
      identity={{
        userId: session.user.id,
        organizationId: organization.id,
        sessionId: session.session.id,
        impersonating: Boolean(session.session.impersonatedBy),
      }}
    />
  );
}
