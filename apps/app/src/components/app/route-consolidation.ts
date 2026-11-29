/**
 * Mapa centralizado de consolidação de rotas v2 (`24 → 15` telas essenciais)
 * conforme `0.3 · Mapa de Consolidação` (`new-open-ministry.pen`) e
 * `Decisions/007 - Repaginacao Santuario Editorial.md`.
 *
 * Mantém compatibilidade total com rotas legadas durante a Onda F0
 * antes dos redirects permanentes na Onda F1.
 */

export type EditorialNavSection = "Hoje" | "Ministério" | "Organização";

export type CanonicalRouteSpec = {
  href: string;
  label: string;
  section: EditorialNavSection;
  mobileTab?: boolean;
  requiresLeader?: boolean;
  /** Rotas legadas absorvidas por esta tela canônica. */
  absorbedRoutes?: readonly string[];
};

export const CANONICAL_V2_ROUTES: readonly CanonicalRouteSpec[] = [
  // Hoje
  { href: "/", label: "Início", section: "Hoje", mobileTab: true },
  { href: "/tasks", label: "Minhas tarefas", section: "Hoje" },
  { href: "/bible", label: "Bíblia", section: "Hoje" },

  // Ministério
  {
    href: "/calendar",
    label: "Agenda",
    section: "Ministério",
    mobileTab: true,
    absorbedRoutes: ["/events"],
  },
  {
    href: "/schedules",
    label: "Escalas",
    section: "Ministério",
    mobileTab: true,
  },
  {
    href: "/departments",
    label: "Departamentos",
    section: "Ministério",
    absorbedRoutes: ["/rehearsals", "/availability"],
  },
  {
    href: "/songs",
    label: "Músicas",
    section: "Ministério",
    mobileTab: true,
  },
  {
    href: "/members",
    label: "Pessoas",
    section: "Ministério",
    absorbedRoutes: ["/birthdays"],
  },
  {
    href: "/announcements",
    label: "Comunicação",
    section: "Ministério",
    absorbedRoutes: ["/notifications", "/emails"],
  },

  // Organização
  {
    href: "/settings",
    label: "Configurações",
    section: "Organização",
    absorbedRoutes: ["/church", "/profile", "/whatsapp"],
  },
  {
    href: "/jobs",
    label: "Operações",
    section: "Organização",
    requiresLeader: true,
  },
] as const;

/**
 * Mapa de destino canônico para rotas legadas a serem redirecionadas na Onda F1.
 */
export const LEGACY_ROUTE_REDIRECTS: Record<string, string> = {
  "/church": "/settings?scope=church",
  "/profile": "/settings?scope=account",
  "/whatsapp": "/settings?scope=church&tab=whatsapp",
  "/events": "/calendar",
  "/birthdays": "/members?tab=birthdays",
  "/rehearsals": "/departments?tab=rehearsals",
  "/notifications": "/announcements?tab=notifications",
  "/emails": "/announcements?tab=logs",
};

export function resolveCanonicalRoute(pathname: string): string {
  const normalized = pathname.startsWith("/dashboard/")
    ? pathname.slice("/dashboard".length)
    : pathname === "/dashboard"
      ? "/"
      : pathname;

  return LEGACY_ROUTE_REDIRECTS[normalized] ?? normalized;
}

export function getCanonicalRoutesBySection(
  section: EditorialNavSection,
): CanonicalRouteSpec[] {
  return CANONICAL_V2_ROUTES.filter((route) => route.section === section);
}
