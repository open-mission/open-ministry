import { redirect } from "next/navigation";

import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";

export default function ProfilePage() {
  redirect(LEGACY_ROUTE_REDIRECTS["/profile"] ?? "/settings?scope=account");
}
