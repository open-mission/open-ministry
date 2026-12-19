"use client";

import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { clearOfflineCacheForIdentityChange } from "@/lib/offline-cache-client";

export function SignOutWithOfflineClear({
  redirectTo,
}: {
  redirectTo: string;
}) {
  return (
    <form action={signOutAction}>
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <Button
        type="submit"
        className="h-10 w-full"
        size="lg"
        onClick={clearOfflineCacheForIdentityChange}
      >
        Sair e usar outra conta
      </Button>
    </form>
  );
}
