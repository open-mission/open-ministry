import { redirect } from "next/navigation";

import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";

export default function ChurchPage() {
  redirect(LEGACY_ROUTE_REDIRECTS["/church"] ?? "/settings?scope=church");
}
