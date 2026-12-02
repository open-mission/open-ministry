import type { NavItem } from "@/components/app/nav-config";
import type { DesktopSidebarItem } from "@/lib/modules/nav";

/** Dados serializáveis enviados do Server Component para o Client Component. */
export type DomainSubtabData = Pick<
  NavItem,
  "href" | "label" | "exact" | "canonicalHref"
>;

/** LucideIcon é uma função: removida antes de cruzar o limite RSC. */
export function toSerializableSubtabs(tabs: NavItem[]): DomainSubtabData[] {
  return tabs.map(({ href, label, exact, canonicalHref }) => ({
    href,
    label,
    exact,
    ...(canonicalHref ? { canonicalHref } : {}),
  }));
}

/** Card serializável de domínio/ação do menu Explorar. */
export type MobileExploreDomainData = {
  key: string;
  href: string;
  canonicalHref?: string;
  label: string;
  exact: boolean;
  tabs: DomainSubtabData[];
  badge?: string;
};

/** Remove `icon` (função) e `matchPrefixes` dos itens antes do limite RSC. */
export function toSerializableExploreDomains(
  items: DesktopSidebarItem[],
): MobileExploreDomainData[] {
  return items.map((item) => ({
    key: item.domain ?? item.href,
    href: item.href,
    ...(item.canonicalHref ? { canonicalHref: item.canonicalHref } : {}),
    label: item.label,
    exact: item.exact,
    tabs: toSerializableSubtabs(item.tabs ?? []),
    ...(item.badge ? { badge: item.badge } : {}),
  }));
}
