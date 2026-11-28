import Link from "next/link";
import {
  HeartHandshakeIcon,
  ShieldCheckIcon,
  UsersIcon,
} from "lucide-react";

import { OpenMinistrySymbol } from "@/components/brand/openministry-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

type AuthShellProps = {
  children: React.ReactNode;
  contentClassName?: string;
};

const highlights = [
  { icon: UsersIcon, label: "Pessoas organizadas" },
  { icon: ShieldCheckIcon, label: "Papéis claros" },
  { icon: HeartHandshakeIcon, label: "Cuidado em comunidade" },
];

/**
 * A.1 (Desktop 50/50) & A.2 (Mobile cabeçalho verde-pinho) — Santuário Editorial.
 */
export function AuthShell({ children, contentClassName }: AuthShellProps) {
  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-editorial-pine-dark p-10 text-[#FDFBF7] lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-28 -left-24 size-108 rounded-full border border-white/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute top-28 -right-40 size-128 rounded-full border border-editorial-gold/15"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-44 left-10 size-104 rounded-full bg-editorial-gold/10 blur-3xl"
        />

        <Link
          href="/"
          className="relative flex w-fit items-center gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-editorial-gold/50"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-editorial-gold text-editorial-pine-dark shadow-xs">
            <OpenMinistrySymbol className="size-5" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-heading text-xl font-semibold tracking-tight text-[#FDFBF7]">
              OpenMinistry
            </span>
            <span className="mt-1 text-[11px] tracking-[0.16em] text-[#B7CFC9] uppercase">
              Santuário Editorial
            </span>
          </span>
        </Link>

        <div className="relative my-auto max-w-md space-y-6 py-14">
          <div
            aria-hidden
            className="h-1 w-12 rounded-full bg-editorial-gold/80"
          />
          <p className="font-heading text-4xl leading-[1.1] tracking-tight text-balance xl:text-[2.65rem]">
            Organize cultos, escalas e equipes com leveza — para cuidar das
            pessoas.
          </p>
          <p className="max-w-sm text-sm leading-relaxed text-[#D3E2DE]">
            Um único lugar para voluntários, líderes de louvor, mídia e pastores
            caminharem juntos com clareza.
          </p>
        </div>

        <div className="relative flex flex-wrap gap-x-6 gap-y-3 text-xs text-[#B7CFC9]">
          {highlights.map(({ icon: Icon, label }) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <Icon className="size-3.5 text-editorial-gold" />
              {label}
            </span>
          ))}
        </div>
      </aside>

      <section className="relative flex min-h-svh flex-col bg-background">
        {/* A.2 Mobile header em verde-pinho + controles discretos no desktop */}
        <header className="flex items-center justify-between bg-editorial-pine-dark px-5 py-4 text-[#FDFBF7] lg:bg-transparent lg:px-8 lg:py-5 lg:text-foreground">
          <Link href="/" className="flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-xl bg-editorial-gold text-editorial-pine-dark">
              <OpenMinistrySymbol className="size-4.5" />
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight">
              OpenMinistry
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-[#D3E2DE] transition-colors hover:text-white lg:min-h-9 lg:text-muted-foreground lg:hover:text-foreground"
            >
              Voltar ao site
            </Link>
          </div>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 py-8 pb-16 sm:px-8">
          <div className={cn("w-full max-w-md", contentClassName)}>
            {children}
          </div>
        </div>
      </section>
    </main>
  );
}
