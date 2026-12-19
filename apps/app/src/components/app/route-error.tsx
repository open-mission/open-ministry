"use client";

import Link from "next/link";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { appLogger } from "@/lib/telemetry/logger";

export function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    appLogger.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[55vh] w-full items-center justify-center p-6">
      <ErrorState
        variant="server"
        primaryAction={
          <Button onClick={retry} className="min-h-11 w-full">
            Tentar novamente
          </Button>
        }
        secondaryAction={
          <Button asChild variant="outline" className="min-h-11 w-full">
            <Link href="/">Voltar para o Início</Link>
          </Button>
        }
      />
    </div>
  );
}
