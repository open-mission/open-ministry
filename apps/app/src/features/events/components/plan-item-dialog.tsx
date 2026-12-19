"use client";

import { invalidateEventPreview } from "@/features/events/components/invalidate-event-preview";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ClockIcon,
  FolderPlusIcon,
  Loader2Icon,
  Music2Icon,
  PlusIcon,
  RefreshCwIcon,
  UserIcon,
} from "lucide-react";

import type { PlanItemFormState } from "@/app/actions/events";
import { toastActionError } from "@/components/ui/feedback-toast";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  createPlanItemV1,
  updatePlanItemV1,
} from "@/lib/api-v1/worship-endpoints";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useStableIsMobile } from "@/hooks/use-stable-is-mobile";
import { formatDurationSeconds, parseDurationToSeconds } from "@/lib/plan-utils";
import { getInitials } from "@/lib/format";
import type {
  PersonOption,
  PlanCatalogState,
  SongOption,
} from "./plan-editor/plan-editor.types";
import { usePlanCatalog } from "./plan-editor/use-plan-catalog";
import { PlanSongPicker } from "./plan-song-picker";

export type { PersonOption, SongOption };

type PlanItemDialogProps = {
  eventId: string;
  people?: PersonOption[];
  songs?: SongOption[];
  catalog?: PlanCatalogState;
  initialPerson?: PersonOption | null;
  initialSong?: SongOption | null;
  mode: "create-item" | "create-header" | "edit";
  initialItem?: {
    id: string;
    type: "header" | "item";
    title: string;
    description: string | null;
    durationSeconds: number;
    personId: string | null;
    customResponsible: string | null;
    songId?: string | null;
  };
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onItemSaved?: (savedItem: {
    id?: string;
    type: "header" | "item";
    title: string;
    description: string | null;
    durationSeconds: number;
    personId: string | null;
    customResponsible: string | null;
    songId?: string | null;
    person?: PersonOption | null;
    song?: SongOption | null;
  }) => void;
};

export function PlanItemDialog({
  eventId,
  people,
  songs,
  catalog,
  initialPerson,
  initialSong,
  mode,
  initialItem,
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
  onItemSaved,
}: PlanItemDialogProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setOpen = setControlledOpen ?? setInternalOpen;
  const isMobile = useStableIsMobile(isOpen);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (refreshTimer.current !== null) clearTimeout(refreshTimer.current);
    };
  }, []);

  const isHeader =
    mode === "create-header" || (mode === "edit" && initialItem?.type === "header");

  const fallbackCatalog = usePlanCatalog({
    initialPeople: catalog ? [] : people,
    initialSongs: catalog ? [] : songs,
    canManage: !catalog && !isHeader,
  });
  const activeCatalog = catalog ?? fallbackCatalog;
  const ensureCatalogLoaded = activeCatalog.ensureLoaded;

  useEffect(() => {
    if (isOpen && !isHeader) {
      ensureCatalogLoaded();
    }
  }, [isOpen, isHeader, ensureCatalogLoaded]);

  const mergedPeople = useMemo(() => {
    if (
      !initialPerson ||
      activeCatalog.people.some((person) => person.id === initialPerson.id)
    ) {
      return activeCatalog.people;
    }
    return [initialPerson, ...activeCatalog.people];
  }, [activeCatalog.people, initialPerson]);

  const mergedSongs = useMemo(() => {
    if (
      !initialSong ||
      activeCatalog.songs.some((song) => song.id === initialSong.id)
    ) {
      return activeCatalog.songs;
    }
    return [initialSong, ...activeCatalog.songs];
  }, [activeCatalog.songs, initialSong]);

  const [responsibleType, setResponsibleType] = useState<"person" | "custom">(
    initialItem?.personId ? "person" : "custom",
  );
  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    initialItem?.personId ?? "",
  );
  const [selectedSongId, setSelectedSongId] = useState<string>(
    initialItem?.songId ?? "none",
  );
  const [formInstance, setFormInstance] = useState(0);
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && mode === "create-item") {
      setResponsibleType("custom");
      setSelectedPersonId("");
      setSelectedSongId("none");
      setDurationInput("5:00");
      setFormInstance((current) => current + 1);
    }
    setOpen(nextOpen);
  };
  const [durationInput, setDurationInput] = useState<string>(
    initialItem?.durationSeconds
      ? formatDurationSeconds(initialItem.durationSeconds)
      : "5:00",
  );

  const [state, formAction, isPending] = useActionState<
    PlanItemFormState,
    FormData
  >(async (_prevState, formData) => {
    const title = String(formData.get("title") ?? "").trim();
    if (!title) {
      toast.error("Informe um título para o momento.");
      return { error: "Informe um título para o momento." };
    }

    const durationSeconds = !isHeader ? parseDurationToSeconds(durationInput) : 0;
    const descriptionRaw = String(formData.get("description") ?? "").trim();
    const personId =
      responsibleType === "person" && selectedPersonId ? selectedPersonId : null;
    const customResponsibleRaw =
      responsibleType === "custom"
        ? String(formData.get("customResponsible") ?? "").trim()
        : "";
    const songId =
      selectedSongId && selectedSongId !== "none" ? selectedSongId : null;

    const payload = {
      type: (isHeader ? "header" : "item") as "header" | "item",
      title,
      description: descriptionRaw || undefined,
      durationSeconds,
      personId,
      customResponsible: customResponsibleRaw || null,
      songId,
    };

    try {
      const saved =
        mode === "edit" && initialItem?.id
          ? await updatePlanItemV1(initialItem.id, payload)
          : await createPlanItemV1(eventId, payload);

      toast.success(
        mode === "edit"
          ? "Item atualizado com sucesso."
          : isHeader
            ? "Seção criada no cronograma."
            : "Item adicionado ao cronograma.",
      );
      if (onItemSaved) {
        onItemSaved({
          id: saved.data.id ?? initialItem?.id,
          type: payload.type,
          title: payload.title,
          description: descriptionRaw || null,
          durationSeconds: payload.durationSeconds,
          personId: payload.personId,
          customResponsible: payload.customResponsible,
          songId: payload.songId,
          person: payload.personId
            ? (mergedPeople.find((person) => person.id === payload.personId) ??
              null)
            : null,
          song: payload.songId
            ? (mergedSongs.find((song) => song.id === payload.songId) ?? null)
            : null,
        });
      }
      setOpen(false);
      // Não concorra com a animação/limpeza de fechamento do modal.
      if (refreshTimer.current !== null) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => {
        refreshTimer.current = null;
        invalidateEventPreview(eventId);
        startTransition(() => router.refresh());
      }, isMobile ? 550 : 220);
      return { success: true };
    } catch (error) {
      const message = getApiV1ErrorMessage(
        error,
        "Não foi possível salvar o item do cronograma.",
      );
      toastActionError({ message });
      return { error: message };
    }
  }, undefined);

  const titleText =
    mode === "edit"
      ? isHeader
        ? "Editar Seção"
        : "Editar Item do Cronograma"
      : isHeader
        ? "Nova Seção no Cronograma"
        : "Novo Item no Cronograma";

  const descriptionText = isHeader
    ? "Defina um cabeçalho para agrupar momentos do culto (ex: LOUVOR, MENSAGEM, INTRODUÇÃO)."
    : "Cadastre momentos do culto com tempo estimado, descrição e quem conduzirá.";

  const submitButtonText = isPending
    ? "Salvando..."
    : mode === "edit"
      ? "Salvar alterações"
      : isHeader
        ? "Criar Seção"
        : "Adicionar Item";

  const triggerButton =
    mode === "create-header" ? (
      <Button variant="outline" size="sm" className="gap-1.5">
        <FolderPlusIcon className="size-3.5" />
        Adicionar Seção
      </Button>
    ) : mode === "create-item" ? (
      <Button size="sm" className="gap-1.5">
        <PlusIcon className="size-3.5" />
        Adicionar Item
      </Button>
    ) : null;

  if (isMobile) {
    return (
      <Drawer open={isOpen} onOpenChange={handleOpenChange}>
        {trigger ? (
          <DrawerTrigger asChild>{trigger}</DrawerTrigger>
        ) : triggerButton ? (
          <DrawerTrigger asChild>{triggerButton}</DrawerTrigger>
        ) : null}

        <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[94vh] h-[94vh] flex flex-col">
          <DrawerHeader className="text-left px-4 pt-3 pb-2 shrink-0">
            <DrawerTitle>{titleText}</DrawerTitle>
            <DrawerDescription>{descriptionText}</DrawerDescription>
          </DrawerHeader>

          <form key={formInstance} action={formAction} className="flex flex-1 flex-col min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-2 space-y-4">
              <PlanItemFields
                eventId={eventId}
                initialItem={initialItem}
                isHeader={isHeader}
                durationInput={durationInput}
                setDurationInput={setDurationInput}
                responsibleType={responsibleType}
                setResponsibleType={setResponsibleType}
                selectedPersonId={selectedPersonId}
                setSelectedPersonId={setSelectedPersonId}
                people={mergedPeople}
                songs={mergedSongs}
                isLoadingPeople={activeCatalog.isLoadingPeople}
                isLoadingSongs={activeCatalog.isLoadingSongs}
                peopleError={activeCatalog.peopleError}
                songsError={activeCatalog.songsError}
                songsForbidden={activeCatalog.songsForbidden}
                hasInitialSong={Boolean(initialSong)}
                onRetryPeople={activeCatalog.retryPeople}
                onRetrySongs={activeCatalog.retrySongs}
                selectedSongId={selectedSongId}
                setSelectedSongId={setSelectedSongId}
                state={state}
              />
            </div>

            <DrawerFooter className="px-4 py-3 shrink-0 border-t bg-background">
              <Button type="submit" disabled={isPending} className="w-full">
                {submitButtonText}
              </Button>
              <DrawerClose asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  className="w-full"
                >
                  Cancelar
                </Button>
              </DrawerClose>
            </DrawerFooter>
          </form>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : triggerButton ? (
        <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      ) : null}

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{titleText}</DialogTitle>
          <DialogDescription>{descriptionText}</DialogDescription>
        </DialogHeader>

        <form key={formInstance} action={formAction} className="space-y-4 py-2">
          <PlanItemFields
            eventId={eventId}
            initialItem={initialItem}
            isHeader={isHeader}
            durationInput={durationInput}
            setDurationInput={setDurationInput}
            responsibleType={responsibleType}
            setResponsibleType={setResponsibleType}
            selectedPersonId={selectedPersonId}
            setSelectedPersonId={setSelectedPersonId}
            people={mergedPeople}
            songs={mergedSongs}
            isLoadingPeople={activeCatalog.isLoadingPeople}
            isLoadingSongs={activeCatalog.isLoadingSongs}
            peopleError={activeCatalog.peopleError}
            songsError={activeCatalog.songsError}
            songsForbidden={activeCatalog.songsForbidden}
            hasInitialSong={Boolean(initialSong)}
            onRetryPeople={activeCatalog.retryPeople}
            onRetrySongs={activeCatalog.retrySongs}
            selectedSongId={selectedSongId}
            setSelectedSongId={setSelectedSongId}
            state={state}
          />

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isPending}>
              {submitButtonText}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PlanItemFields({
  eventId,
  initialItem,
  isHeader,
  durationInput,
  setDurationInput,
  responsibleType,
  setResponsibleType,
  selectedPersonId,
  setSelectedPersonId,
  people,
  songs,
  isLoadingPeople,
  isLoadingSongs,
  peopleError,
  songsError,
  songsForbidden,
  hasInitialSong,
  onRetryPeople,
  onRetrySongs,
  selectedSongId,
  setSelectedSongId,
  state,
}: {
  eventId: string;
  initialItem?: PlanItemDialogProps["initialItem"];
  isHeader: boolean;
  durationInput: string;
  setDurationInput: (val: string) => void;
  responsibleType: "person" | "custom";
  setResponsibleType: (val: "person" | "custom") => void;
  selectedPersonId: string;
  setSelectedPersonId: (val: string) => void;
  people: PersonOption[];
  songs: SongOption[];
  isLoadingPeople: boolean;
  isLoadingSongs: boolean;
  peopleError: string | null;
  songsError: string | null;
  songsForbidden: boolean;
  hasInitialSong: boolean;
  onRetryPeople: () => void;
  onRetrySongs: () => void;
  selectedSongId: string;
  setSelectedSongId: (val: string) => void;
  state: PlanItemFormState;
}) {
  const showSongField =
    !isHeader &&
    (isLoadingSongs ||
      Boolean(songsError) ||
      (!songsForbidden && songs.length > 0) ||
      hasInitialSong);

  return (
    <>
      <input type="hidden" name="eventId" value={eventId} />
      {initialItem?.id ? (
        <input type="hidden" name="id" value={initialItem.id} />
      ) : null}
      <input type="hidden" name="type" value={isHeader ? "header" : "item"} />

      <FieldGroup>
        <Field data-invalid={Boolean(state?.fieldErrors?.title)}>
          <FieldLabel htmlFor="plan-title">
            {isHeader ? "Nome da seção" : "Título do momento"}
          </FieldLabel>
          <Input
            id="plan-title"
            name="title"
            defaultValue={initialItem?.title ?? ""}
            placeholder={
              isHeader
                ? "ex: INTRODUÇÃO, LOUVOR & ADORAÇÃO, MENSAGEM"
                : "ex: Oração Inicial, Saudação aos Visitantes, Louvor: Hosana"
            }
            required
            className="h-10"
            aria-invalid={Boolean(state?.fieldErrors?.title)}
          />
          <FieldError
            errors={state?.fieldErrors?.title?.map((m) => ({ message: m }))}
          />
        </Field>

        {showSongField ? (
          <Field>
            <FieldLabel htmlFor="plan-song-select" className="flex items-center gap-1.5">
              <Music2Icon className="size-3.5 text-primary" />
              Música do Repertório (opcional)
            </FieldLabel>
            {isLoadingSongs && songs.length === 0 ? (
              <div
                role="status"
                aria-busy="true"
                className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-input bg-muted/30 px-3 text-sm text-muted-foreground"
              >
                <Loader2Icon className="size-4 animate-spin" />
                <span>Carregando músicas do repertório...</span>
              </div>
            ) : songs.length > 0 ? (
              <PlanSongPicker
                songs={songs}
                value={selectedSongId}
                onChange={setSelectedSongId}
                disabled={isLoadingSongs}
              />
            ) : null}
            {songsError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <span>{songsError}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={onRetrySongs}
                  className="h-7 gap-1 text-destructive hover:text-destructive"
                >
                  <RefreshCwIcon className="size-3" />
                  Tentar novamente
                </Button>
              </div>
            ) : null}
            <FieldDescription>
              Vincula cifras e links diretamente ao momento do culto.
            </FieldDescription>
          </Field>
        ) : null}

        {!isHeader ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(state?.fieldErrors?.durationSeconds)}>
                <FieldLabel htmlFor="duration">Duração (MM:SS ou min)</FieldLabel>
                <div className="relative">
                  <ClockIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="duration"
                    value={durationInput}
                    onChange={(e) => setDurationInput(e.target.value)}
                    placeholder="ex: 5:00 ou 10"
                    className="h-10 pl-9"
                  />
                </div>
                <FieldDescription>
                  Ex: 5:00 para 5 min, 12:30 para 12m 30s.
                </FieldDescription>
                <FieldError
                  errors={state?.fieldErrors?.durationSeconds?.map((m) => ({
                    message: m,
                  }))}
                />
              </Field>

              <Field>
                <FieldLabel>Tipo de responsável</FieldLabel>
                <div className="flex h-10 items-center rounded-lg border bg-muted/40 p-1">
                  <button
                    type="button"
                    onClick={() => setResponsibleType("person")}
                    className={`flex-1 rounded-md text-xs font-medium py-1.5 transition-colors ${
                      responsibleType === "person"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Pessoa da Igreja
                  </button>
                  <button
                    type="button"
                    onClick={() => setResponsibleType("custom")}
                    className={`flex-1 rounded-md text-xs font-medium py-1.5 transition-colors ${
                      responsibleType === "custom"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Nome Manual
                  </button>
                </div>
              </Field>
            </div>

            {responsibleType === "person" ? (
              <Field>
                <FieldLabel htmlFor="person-select">Responsável</FieldLabel>
                <Select
                  value={selectedPersonId}
                  onValueChange={setSelectedPersonId}
                  disabled={isLoadingPeople && people.length === 0}
                >
                  <SelectTrigger id="person-select" className="h-10">
                    <SelectValue
                      placeholder={
                        isLoadingPeople && people.length === 0
                          ? "Carregando pessoas..."
                          : "Selecione uma pessoa..."
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {people.length === 0 ? (
                      <div className="px-2 py-1.5 text-xs text-muted-foreground">
                        {isLoadingPeople
                          ? "Carregando pessoas..."
                          : "Nenhuma pessoa disponível."}
                      </div>
                    ) : (
                      people.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          <div className="flex items-center gap-2">
                            <Avatar className="size-5">
                              <AvatarImage src={p.avatarUrl ?? undefined} />
                              <AvatarFallback className="text-[11px]">
                                {getInitials(p.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span>{p.name}</span>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                {peopleError ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                    <span>{peopleError}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={onRetryPeople}
                      className="h-7 gap-1 text-destructive hover:text-destructive"
                    >
                      <RefreshCwIcon className="size-3" />
                      Tentar novamente
                    </Button>
                  </div>
                ) : null}
              </Field>
            ) : (
              <Field>
                <FieldLabel htmlFor="custom-responsible">
                  Responsável (nome ou ministério)
                </FieldLabel>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="custom-responsible"
                    name="customResponsible"
                    defaultValue={initialItem?.customResponsible ?? ""}
                    placeholder="ex: Ir. Kely, Pr. Leandro | Priscila, Ministério de Louvor"
                    className="h-10 pl-9"
                  />
                </div>
              </Field>
            )}

            <Field data-invalid={Boolean(state?.fieldErrors?.description)}>
              <FieldLabel htmlFor="plan-desc">
                Detalhes / Músicas / Passagens bíblicas
              </FieldLabel>
              <Textarea
                id="plan-desc"
                name="description"
                defaultValue={initialItem?.description ?? ""}
                placeholder="ex: Louvor: Jesus em tua presença; Leitura bíblica: Salmo 23; Notas da equipe..."
                rows={3}
              />
              <FieldError
                errors={state?.fieldErrors?.description?.map((m) => ({
                  message: m,
                }))}
              />
            </Field>
          </>
        ) : null}
      </FieldGroup>
    </>
  );
}
