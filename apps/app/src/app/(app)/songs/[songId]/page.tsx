import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { SongDetailView } from "@/components/songs/song-detail-view";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { SongsQueryScopeProvider } from "@/hooks/songs-query-scope";
import {
  getSongArrangements,
  type DepartmentArrangement,
} from "@/features/songs/services/song-arrangements.service";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";
import { getSong } from "@/lib/songs";

export const metadata: Metadata = {
  title: "Detalhes da Música",
};

export default function SongDetailPage({
  params,
}: {
  params: Promise<{ songId: string }>;
}) {
  return (
    <Suspense fallback={<SongDetailSkeleton />}>
      <SongDetailContent params={params} />
    </Suspense>
  );
}

async function SongDetailContent({
  params,
}: {
  params: Promise<{ songId: string }>;
}) {
  await connection();

  const { songId } = await params;
  const { organization, session, isAdmin } = await requireOrganizationContext();

  const [hasAccess, canUpdate, canDelete] = await Promise.all([
    can("music", "read"),
    can("music", "updateSong"),
    can("music", "deleteSong"),
  ]);
  if (!hasAccess) {
    return (
      <div className="mx-auto flex w-full max-w-4xl items-center justify-center py-12">
        <ErrorState
          variant="forbidden"
          title="Acesso restrito ao repertório"
          description="O módulo de Música não está liberado para sua conta ou departamento nesta igreja."
          primaryAction={
            <Button asChild className="min-h-11">
              <Link href="/">Voltar ao Início</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const song = await getSong(organization.id, songId);
  if (!song) {
    notFound();
  }

  let initialArrangements: DepartmentArrangement[] = [];
  try {
    initialArrangements = await getSongArrangements(
      organization.id,
      session.user.id,
      isAdmin,
      songId,
    );
  } catch {
    // Notas e formação são um complemento: a cifra/letra continua disponível
    // mesmo se o carregamento dos arranjos falhar.
    initialArrangements = [];
  }

  return (
    <SongsQueryScopeProvider
      scope={[organization.id, session.user.id, session.session.id]}
    >
      <SongDetailView
        initialSong={song}
        songId={songId}
        canUpdate={canUpdate}
        canDelete={canDelete}
        canAddToNextService={hasAccess}
        initialArrangements={initialArrangements}
      />
    </SongsQueryScopeProvider>
  );
}

function SongDetailSkeleton() {
  return <PageSkeleton variant="detail" label="Carregando detalhes da música" />;
}
