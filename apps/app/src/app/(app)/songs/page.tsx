import { trackModuleLoad } from "@/lib/telemetry/module-load";
import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { DomainSubtabs } from "@/components/app/domain-subtabs-server";
import { SongsListView } from "@/components/songs/songs-list-view";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageSkeleton } from "@/components/ui/loading-state";
import { SongsQueryScopeProvider } from "@/hooks/songs-query-scope";
import { requireOrganizationContext } from "@/lib/organizations";
import { can } from "@/lib/permissions/service";
import {
  getNextServiceSetlist,
  listSongCollections,
  listSongsSummary,
} from "@/lib/songs";

export const metadata: Metadata = {
  title: "Músicas & Repertório",
  description: "Gerencie o repertório musical da igreja, letras, cifras e links.",
};

export default function SongsPage() {
  return (
    <Suspense fallback={<SongsSkeleton />}>
      <SongsContent />
    </Suspense>
  );
}

async function SongsContent() {
  await connection();

  const { organization, session } = await requireOrganizationContext();
  const [hasAccess, canCreate, canReorder] = await Promise.all([
    can("music", "read"),
    can("music", "createSong"),
    can("music", "updateSong"),
  ]);

  if (!hasAccess) {
    return (
      <div className="mx-auto flex w-full max-w-4xl items-center justify-center py-12">
        <ErrorState
          variant="forbidden"
          title="Módulo de Música não ativado"
          description="O módulo de Repertório Musical não está liberado para sua igreja ou departamento. Peça acesso à liderança se precisar consultar cifras e letras."
          primaryAction={
            <Button asChild className="min-h-11">
              <Link href="/">Voltar ao Início</Link>
            </Button>
          }
        />
      </div>
    );
  }

  await trackModuleLoad("songs");
  const [songs, collections, nextSetlist] = await Promise.all([
    listSongsSummary(organization.id),
    listSongCollections(organization.id),
    getNextServiceSetlist(organization.id).catch(() => null),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 min-w-0">
      <DomainSubtabs domain="louvor" />
      <SongsQueryScopeProvider
        scope={[organization.id, session.user.id, session.session.id]}
      >
        <SongsListView
          songs={songs}
          nextSetlist={nextSetlist}
          existingCollections={collections}
          organizationName={organization.name}
          canManage={canCreate}
          canAddToNextService={hasAccess}
          canReorder={canReorder}
        />
      </SongsQueryScopeProvider>
    </div>
  );
}

function SongsSkeleton() {
  return <PageSkeleton variant="list" label="Carregando músicas" />;
}
