"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import {
  ArrowRightLeftIcon,
  BellIcon,
  ChevronsUpDownIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  SparklesIcon,
  SunIcon,
  UserIcon,
  UserPlusIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

import { SignOutConfirmDialog } from "@/components/app/sign-out-confirm-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { releaseNotesStore } from "@/lib/release-notes-store";
import { CURRENT_APP_VERSION } from "@/config/release-notes-version";
import { useDeviceSessions } from "@/hooks/use-device-sessions";
import { getInitials, roleLabel } from "@/lib/format";
import { clearOfflineCacheForIdentityChange } from "@/lib/offline-cache-client";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const themeOptions = [
  { value: "light", label: "Claro", icon: SunIcon },
  { value: "dark", label: "Escuro", icon: MoonIcon },
  { value: "system", label: "Sistema", icon: MonitorIcon },
] as const;

export function NavUser({
  user,
  role,
}: {
  user: {
    name: string;
    email: string;
    image?: string | null;
  };
  role: string;
}) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [switching, setSwitching] = useState(false);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);

  // Consulta as sessões ativas no dispositivo usando o hook do multiSession
  const { sessions: deviceSessions } = useDeviceSessions();

  const otherSessions = (deviceSessions ?? []).filter(
    (s) => s.user.email !== user.email,
  );

  const handleSwitchSession = async (
    sessionToken: string,
    targetName: string,
  ) => {
    if (switching) return;
    setSwitching(true);
    toast.loading(`Alternando para ${targetName}...`, {
      id: "switch-account",
    });
    try {
      const res = await authClient.multiSession.setActive({ sessionToken });
      if (res?.error) {
        toast.error(res.error.message || "Erro ao alternar conta.", {
          id: "switch-account",
        });
        setSwitching(false);
        return;
      }
      clearOfflineCacheForIdentityChange();
      toast.success(`Conectado como ${targetName}!`, { id: "switch-account" });
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Erro inesperado ao alternar conta.", {
        id: "switch-account",
      });
      setSwitching(false);
    }
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="h-auto gap-2.5 rounded-lg border border-sidebar-border bg-background px-2 py-1.5 group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarImage src={user.image ?? undefined} alt={user.name} />
                <AvatarFallback className="rounded-lg bg-primary/10 text-xs font-medium text-primary">
                  {getInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-medium">{user.name}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {user.email}
                </span>
              </div>
              <ChevronsUpDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-xl p-1"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={8}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2.5 px-2 py-2 text-left text-sm">
                <Avatar className="size-9 rounded-lg">
                  <AvatarImage src={user.image ?? undefined} alt={user.name} />
                  <AvatarFallback className="rounded-lg bg-primary/10 text-xs font-medium text-primary">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium">{user.name}</span>
                    <span
                      className="inline-flex size-2 rounded-full bg-emerald-500"
                      title="Conta ativa"
                    />
                  </div>
                  <span className="truncate text-xs text-muted-foreground">
                    {user.email}
                  </span>
                  <span className="mt-0.5 inline-block text-[11px] font-medium uppercase tracking-wider text-primary">
                    {roleLabel(role)}
                  </span>
                </div>
              </div>
            </DropdownMenuLabel>

            {/* Outras contas conectadas no mesmo dispositivo */}
            {otherSessions.length > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="px-2 py-1 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase">
                  Alternar Conta
                </DropdownMenuLabel>
                <DropdownMenuGroup>
                  {otherSessions.map((s) => (
                    <DropdownMenuItem
                      key={s.session.token}
                      disabled={switching}
                      onClick={() =>
                        handleSwitchSession(s.session.token, s.user.name)
                      }
                      className="flex cursor-pointer items-center gap-2.5 px-2 py-2"
                    >
                      <Avatar className="size-7 rounded-lg">
                        <AvatarImage
                          src={s.user.image ?? undefined}
                          alt={s.user.name}
                        />
                        <AvatarFallback className="rounded-lg bg-muted text-[11px] font-medium">
                          {getInitials(s.user.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="grid flex-1 text-left text-xs leading-tight">
                        <span className="truncate font-medium">
                          {s.user.name}
                        </span>
                        <span className="truncate text-[11px] text-muted-foreground">
                          {s.user.email}
                        </span>
                      </div>
                      <ArrowRightLeftIcon className="size-3.5 text-muted-foreground shrink-0" />
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </>
            ) : null}

            <DropdownMenuSeparator />

            {/* Opção para conectar outra conta */}
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link
                  href="/login?redirect=/"
                  className="flex cursor-pointer items-center gap-2 text-xs"
                >
                  <UserPlusIcon className="size-4" />
                  <span>Conectar outra conta</span>
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/settings?scope=account" className="cursor-pointer gap-2">
                  <UserIcon className="size-4" />
                  <span>Meu perfil</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href="/settings"
                  prefetch={true}
                  className="cursor-pointer gap-2"
                >
                  <SettingsIcon className="size-4" />
                  <span>Configurações</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link
                  href="/notifications"
                  prefetch={true}
                  className="cursor-pointer gap-2"
                >
                  <BellIcon className="size-4" />
                  <span>Notificações</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => releaseNotesStore.open()}
                className="cursor-pointer gap-2"
              >
                <SparklesIcon className="size-4 text-primary" />
                <span>O que há de novo</span>
                <span className="ml-auto rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                  v{CURRENT_APP_VERSION}
                </span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <div className="px-2 py-1.5">
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                Tema
              </p>
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted/60 p-1">
                {themeOptions.map((opt) => {
                  const isSelected = mounted && theme === opt.value;
                  const Icon = opt.icon;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setTheme(opt.value)}
                      className={cn(
                        "flex min-h-7 items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium transition-colors cursor-pointer",
                        isSelected
                          ? "bg-background text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                setShowSignOutConfirm(true);
              }}
              className="flex w-full items-center gap-2 text-destructive focus:text-destructive cursor-pointer"
            >
              <LogOutIcon className="size-4" />
              <span>Sair da conta</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>

      <SignOutConfirmDialog
        open={showSignOutConfirm}
        onOpenChange={setShowSignOutConfirm}
      />
    </SidebarMenu>
  );
}
