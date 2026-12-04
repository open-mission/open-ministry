"use client";

import { useState } from "react";
import Image from "next/image";
import { Music2Icon, PlusIcon, SearchXIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StandardEmptyState } from "@/components/ui/empty-state";
import { AddSongChoiceDialog } from "../add-song-choice-dialog";
import { SongFormDialog } from "../song-form-dialog";

type SongsEmptyStateProps = {
  hasSongs: boolean;
  canManage: boolean;
  existingCollections: string[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  /** Termo digitado, para a copy "Nenhuma música encontrada para X". */
  searchTerm?: string;
  /** Filtro de tom ativo, citado na dica do estado filtrado. */
  toneLabel?: string | null;
};

/**
 * ST.4 — vazios do repertório (`quadro ST.4`):
 * primeiro acesso ("Seu repertório ainda está vazio") e busca sem resultado.
 * As artes vêm de `public/onboarding/` com tamanho fixo e `alt=""`.
 */
export function SongsEmptyState({
  hasSongs,
  canManage,
  existingCollections,
  hasActiveFilters,
  onClearFilters,
  searchTerm = "",
  toneLabel = null,
}: SongsEmptyStateProps) {
  const [manualOpen, setManualOpen] = useState(false);
  const term = searchTerm.trim();

  if (!hasSongs) {
    return (
      <>
        <StandardEmptyState
          variant="first-time"
          icon={<Music2Icon className="size-6" aria-hidden="true" />}
          title="Seu repertório ainda está vazio"
          description="Importe uma cifra por link ou cadastre a primeira música para montar o louvor de domingo."
          illustration={
            <Image
              src="/onboarding/worship.jpg"
              alt=""
              width={148}
              height={96}
              className="rounded-xl object-cover"
            />
          }
          primaryAction={
            canManage ? (
              <AddSongChoiceDialog
                existingCollections={existingCollections}
                trigger={
                  <Button className="min-h-11 gap-1.5 font-semibold shadow-xs">
                    <PlusIcon className="size-4" aria-hidden="true" />
                    Importar música
                  </Button>
                }
              />
            ) : undefined
          }
          secondaryAction={
            canManage ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualOpen(true)}
                className="min-h-11"
              >
                Cadastrar manual
              </Button>
            ) : undefined
          }
        />

        {canManage ? (
          <SongFormDialog
            open={manualOpen}
            onOpenChange={setManualOpen}
            existingCollections={existingCollections}
            canUpdate
            initialTab="dados"
          />
        ) : null}
      </>
    );
  }

  const title = term
    ? `Nenhuma música encontrada para "${term}"`
    : "Nenhuma música encontrada";
  const description = toneLabel
    ? `Tente outro termo ou remova o filtro de tom ${toneLabel} ativo.`
    : "Tente outro termo ou remova os filtros ativos.";

  return (
    <StandardEmptyState
      variant="filtered"
      icon={<SearchXIcon className="size-6" aria-hidden="true" />}
      title={title}
      description={description}
      illustration={
        <Image
          src="/onboarding/scheduling.jpg"
          alt=""
          width={148}
          height={96}
          className="rounded-xl object-cover"
        />
      }
      primaryAction={
        hasActiveFilters ? (
          <Button
            type="button"
            variant="outline"
            onClick={onClearFilters}
            className="min-h-11"
          >
            Limpar busca e filtros
          </Button>
        ) : undefined
      }
    />
  );
}
