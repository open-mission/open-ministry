import type { LucideIcon } from "lucide-react";
import {
  BookOpenIcon,
  CakeIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  CheckSquare2Icon,
  ClipboardListIcon,
  HandHeartIcon,
  LayersIcon,
  LayoutDashboardIcon,
  MailIcon,
  MegaphoneIcon,
  MessageSquareIcon,
  Music2Icon,
  UsersIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact: boolean;
  /**
   * Destino real quando difere do `href` de identidade. Ex.: o item de
   * WhatsApp é identificado por `/whatsapp` (rota legada) mas navega direto
   * para `/settings?scope=church&tab=whatsapp`.
   */
  canonicalHref?: string;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export const navGroups: NavGroup[] = [
  {
    title: "Principal",
    items: [
      {
        href: "/",
        label: "Visão geral",
        icon: LayoutDashboardIcon,
        exact: true,
      },
      {
        href: "/tasks",
        label: "Tarefas",
        icon: CheckSquare2Icon,
        exact: false,
      },
    ],
  },
  {
    title: "Cultos & Escalas",
    items: [
      {
        href: "/calendar",
        label: "Agenda",
        icon: CalendarRangeIcon,
        exact: false,
      },
      {
        href: "/events",
        label: "Cultos e eventos",
        icon: CalendarDaysIcon,
        exact: false,
      },
      {
        href: "/schedules",
        label: "Escalas",
        icon: ClipboardListIcon,
        exact: false,
      },
      {
        href: "/availability",
        label: "Disponibilidade",
        icon: CalendarCheckIcon,
        exact: false,
      },
    ],
  },
  {
    title: "Pessoas & Equipes",
    items: [
      {
        href: "/members",
        label: "Pessoas",
        icon: UsersIcon,
        exact: false,
      },
      {
        href: "/departments",
        label: "Departamentos",
        icon: HandHeartIcon,
        exact: false,
      },
      {
        href: "/birthdays",
        label: "Aniversariantes",
        icon: CakeIcon,
        exact: false,
      },
    ],
  },
  {
    title: "Bíblia",
    items: [
      {
        href: "/bible",
        label: "Bíblia",
        icon: BookOpenIcon,
        exact: false,
      },
    ],
  },
  {
    title: "Comunicação",
    items: [
      {
        href: "/announcements",
        label: "Avisos",
        icon: MegaphoneIcon,
        exact: false,
      },
    ],
  },
];

export const jobsNavItem: NavItem = {
  href: "/jobs",
  label: "Tarefas agendadas",
  icon: LayersIcon,
  exact: false,
};

export const jobsNavGroup: NavGroup = {
  title: "Operações",
  items: [jobsNavItem],
};

/** Destino canônico do WhatsApp da igreja (fatia 2 da consolidação de rotas). */
export const whatsappSettingsHref = "/settings?scope=church&tab=whatsapp";

export const whatsappNavItem: NavItem = {
  href: "/whatsapp",
  canonicalHref: whatsappSettingsHref,
  label: "WhatsApp",
  icon: MessageSquareIcon,
  exact: false,
};

export const emailsNavItem: NavItem = {
  href: "/emails",
  label: "Emails",
  icon: MailIcon,
  exact: false,
};

export const mobileNavItems: NavItem[] = [
  {
    href: "/",
    label: "Início",
    icon: LayoutDashboardIcon,
    exact: true,
  },
  {
    href: "/schedules",
    label: "Escalas",
    icon: ClipboardListIcon,
    exact: false,
  },
  {
    href: "/calendar",
    label: "Agenda",
    icon: CalendarDaysIcon,
    exact: false,
  },
  {
    href: "/songs",
    label: "Músicas",
    icon: Music2Icon,
    exact: false,
  },
];

/** Caminho de um href, ignorando query string e hash (`?scope=…`, `?tab=…`). */
/** Destino de navegação de um item (canônico quando declarado). */
export function navItemHref(item: Pick<NavItem, "href" | "canonicalHref">): string {
  return item.canonicalHref ?? item.href;
}

export function hrefPathname(href: string): string {
  return href.split(/[?#]/, 1)[0] || "/";
}

export function isNavItemActive(
  item: Pick<NavItem, "href" | "exact">,
  pathname: string,
) {
  const href = hrefPathname(item.href);

  if (href === "/") {
    return pathname === "/";
  }
  if (item.exact) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isMobileNavRoute(pathname: string) {
  return (
    pathname === "/" ||
    mobileNavItems.some((item) => pathname === item.href)
  );
}

export function getParentHref(pathname: string) {
  const segments = pathname.split("/").filter(Boolean);
  const normalized = segments[0] === "dashboard" ? segments.slice(1) : segments;

  if (normalized.length <= 1) {
    return "/";
  }

  const parent = `/${normalized.slice(0, -1).join("/")}`;
  return parent === "/events" ? "/calendar" : parent;
}
