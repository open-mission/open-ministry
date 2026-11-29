import { redirect } from "next/navigation";

import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";

export default function WhatsAppPage() {
  redirect(
    LEGACY_ROUTE_REDIRECTS["/whatsapp"] ?? "/settings?scope=church&tab=whatsapp",
  );
}
