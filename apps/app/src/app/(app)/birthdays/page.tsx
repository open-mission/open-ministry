import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LEGACY_ROUTE_REDIRECTS } from "@/components/app/route-consolidation";

export const metadata: Metadata = {
  title: "Aniversariantes",
};

/**
 * Rota legada absorvida por `/members?tab=birthdays` (Mapa de Consolidação v2).
 */
export default function BirthdaysPage() {
  redirect(LEGACY_ROUTE_REDIRECTS["/birthdays"]);
}
