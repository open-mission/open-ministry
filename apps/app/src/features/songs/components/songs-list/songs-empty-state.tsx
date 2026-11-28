"use client";

import { Music2Icon, PlusIcon, SearchXIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { StandardEmptyState } from "@/components/ui/empty-state";
import { AddSongChoiceDialog } from "../add-song-choice-dialog";

type SongsEmptyStateProps = {
  hasSongs: boolean;
  canManage: boolean;
  existingCollections: string[];
  hasActiveFilters: boolean;
  onClearFilters: () => void;
};

export function SongsEmptyState({
  hasSongs,
  canManage,
  existingCollections,
  hasActiveFilters,
  onClearFilters,
}: SongsEmptyStateProps) {
  if (!hasSongs) {
    return (
      <StandardEmptyState
        variant="first-time"
        icon={<Music2Icon className="size-6" aria-hidden="true" />}
        title="Nenhuma música no repertório"
        description="Cadastre as músicas da igreja para organizar letras, cifras, links e vincular aos momentos dos cultos."
        primaryAction={
          canManage ? (
            <AddSongChoiceDialog
              existingCollections={existingCollections}
              trigger={
                <Button className="h-11 gap-1.5 font-semibold shadow-xs md:h-10">
                  <PlusIcon className="size-4" />
                  Adicionar música
                </Button>
              }
            />
          ) : undefined
        }
      />
    );
  }

  return (
    <StandardEmptyState
      variant="filtered"
      icon={<SearchXIcon className="size-6" aria-hidden="true" />}
      title="Nenhuma música encontrada"
      description="Ajuste a busca ou os filtros para ver outras músicas."
      primaryAction={
        hasActiveFilters ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClearFilters}
            className="min-h-11 md:min-h-0"
          >
            Limpar filtros
          </Button>
        ) : undefined
      }
    />
  );
}
