import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-[70dvh] w-full items-center justify-center px-4 py-12">
      <ErrorState
        variant="not-found"
        primaryAction={
          <Button asChild className="min-h-11 w-full">
            <Link href="/">Ir para o Início</Link>
          </Button>
        }
        secondaryAction={
          <Button asChild variant="outline" className="min-h-11 w-full">
            <Link href="/calendar">Abrir Agenda da Igreja</Link>
          </Button>
        }
      />
    </main>
  );
}
