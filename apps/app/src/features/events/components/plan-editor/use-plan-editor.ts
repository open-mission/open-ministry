"use client";

import { invalidateEventPreview } from "@/features/events/components/invalidate-event-preview";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { arrayMove, sortableKeyboardCoordinates } from "@dnd-kit/sortable";

import { toastActionError } from "@/components/ui/feedback-toast";
import { getApiV1ErrorMessage } from "@/lib/api-v1/client";
import {
  deletePlanItemV1,
  reorderPlanItemsV1,
  requestPlanPdfV1,
} from "@/lib/api-v1/worship-endpoints";
import type { QuickDrawerSong } from "@/components/songs/song-quick-drawer";
import { useStableIsMobile } from "@/hooks/use-stable-is-mobile";
import { computePlanItemTimes } from "@/lib/plan-utils";
import type {
  PersonOption,
  PlanEditorProps,
  RawPlanItem,
  SongOption,
} from "./plan-editor.types";
import { usePlanCatalog } from "./use-plan-catalog";

export type SavedPlanItem = {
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
};

export function usePlanEditor({
  eventId,
  eventTitle,
  startsAt,
  endsAt,
  planItems,
  people: initialPeople,
  songs: initialSongs,
  canManage,
}: PlanEditorProps) {
  const router = useRouter();
  const catalog = usePlanCatalog({
    initialPeople,
    initialSongs,
    canManage,
  });
  const people = catalog.people;
  const songs = catalog.songs;
  const [isPending, startTransition] = useTransition();
  const [items, setItems] = useState<RawPlanItem[]>(planItems);
  const [prevPlanItems, setPrevPlanItems] = useState(planItems);
  const [editingItem, setEditingItem] = useState<RawPlanItem | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [mobileEditDrawerOpen, setMobileEditDrawerOpen] = useState(false);
  const [hasUnsavedReorder, setHasUnsavedReorder] = useState(false);
  const [drawerSnapshot, setDrawerSnapshot] = useState<RawPlanItem[]>([]);
  const [showDiscardAlert, setShowDiscardAlert] = useState(false);
  const [selectedSongForDrawer, setSelectedSongForDrawer] =
    useState<QuickDrawerSong | null>(null);
  const [quickDrawerOpen, setQuickDrawerOpen] = useState(false);
  const isMobile = useStableIsMobile(
    mobileEditDrawerOpen ||
      showDiscardAlert ||
      editDialogOpen ||
      Boolean(deletingId),
  );
  const editCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Template and action dialog states
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [manageTemplatesOpen, setManageTemplatesOpen] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);

  useEffect(() => {
    return () => {
      if (editCloseTimer.current !== null) clearTimeout(editCloseTimer.current);
    };
  }, []);

  if (prevPlanItems !== planItems) {
    setPrevPlanItems(planItems);
    setItems(planItems);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const { computedItems, totalPlanSeconds } = computePlanItemTimes(
    startsAt,
    items,
  );

  const eventDurationSeconds = Math.max(
    0,
    Math.round((endsAt.getTime() - startsAt.getTime()) / 1000),
  );

  const diffSeconds = eventDurationSeconds - totalPlanSeconds;

  function handleItemSaved(savedItem: SavedPlanItem) {
    if (savedItem.id) {
      const existingItem = items.find((item) => item.id === savedItem.id);
      if (!existingItem) {
        setItems((prev) => [
          ...prev,
          {
            id: savedItem.id!,
            eventId,
            sectionId: null,
            type: savedItem.type,
            title: savedItem.title,
            description: savedItem.description,
            durationSeconds: savedItem.durationSeconds,
            order: prev.length,
            personId: savedItem.personId,
            customResponsible: savedItem.customResponsible,
            songId: savedItem.songId ?? null,
            person: savedItem.person ?? null,
            song: (savedItem.song as QuickDrawerSong | null | undefined) ?? null,
          },
        ]);
        return;
      }
      setItems((prev) =>
        prev.map((item) =>
          item.id === savedItem.id
            ? {
                ...item,
                title: savedItem.title,
                description: savedItem.description,
                durationSeconds: savedItem.durationSeconds,
                personId: savedItem.personId,
                customResponsible: savedItem.customResponsible,
                songId: savedItem.songId,
                type: savedItem.type,
                person: savedItem.personId
                  ? (savedItem.person ??
                    people.find((p) => p.id === savedItem.personId) ??
                    null)
                  : null,
                song: savedItem.songId
                  ? ((savedItem.song ??
                      songs.find((s) => s.id === savedItem.songId)) as
                      | QuickDrawerSong
                      | undefined) ?? null
                  : null,
              }
            : item,
        ),
      );
    }
  }

  function openEditDialog(item: RawPlanItem) {
    if (editCloseTimer.current !== null) {
      clearTimeout(editCloseTimer.current);
      editCloseTimer.current = null;
    }
    setEditingItem(item);
    setEditDialogOpen(true);
  }

  function handleEditDialogOpenChange(open: boolean) {
    setEditDialogOpen(open);
    if (open) {
      if (editCloseTimer.current !== null) {
        clearTimeout(editCloseTimer.current);
        editCloseTimer.current = null;
      }
      return;
    }
    // Mantém o item montado até o Drawer/Dialog terminar de fechar.
    if (editCloseTimer.current !== null) clearTimeout(editCloseTimer.current);
    editCloseTimer.current = setTimeout(() => {
      editCloseTimer.current = null;
      setEditingItem(null);
    }, isMobile ? 550 : 220);
  }

  const handleOpenSong = (song: QuickDrawerSong) => {
    setSelectedSongForDrawer(song);
    setQuickDrawerOpen(true);
  };

  const handleExportPdfDirect = () => {
    window.open(`/api/v1/plans/${eventId}/pdf`, "_blank");
  };

  const handleExportPdfBackground = () => {
    startTransition(async () => {
      try {
        await requestPlanPdfV1(eventId);
        toast.success(
          "Exportação solicitada em segundo plano! Acompanhe em Operações.",
          {
            action: {
              label: "Ver operações",
              onClick: () => router.push("/jobs"),
            },
          },
        );
      } catch (error) {
        toastActionError({
          message: "Não foi possível enfileirar o PDF em segundo plano.",
          description: getApiV1ErrorMessage(
            error,
            "O processamento em segundo plano ainda não está ativo neste ambiente. Use o download direto.",
          ),
          onRetry: () => handleExportPdfBackground(),
        });
      }
    });
  };

  function openMobileDrawer() {
    setDrawerSnapshot(items);
    setHasUnsavedReorder(false);
    setMobileEditDrawerOpen(true);
  }

  function handleCloseDrawerRequest() {
    if (hasUnsavedReorder) {
      setShowDiscardAlert(true);
    } else {
      setMobileEditDrawerOpen(false);
    }
  }

  function handleDiscardChanges() {
    if (drawerSnapshot.length > 0) {
      const snapshotIds = new Set(drawerSnapshot.map((item) => item.id));
      const addedSinceOpen = items.filter((item) => !snapshotIds.has(item.id));
      setItems([...drawerSnapshot, ...addedSinceOpen]);
    }
    setHasUnsavedReorder(false);
    setShowDiscardAlert(false);
    setMobileEditDrawerOpen(false);
    toast.info("Alterações na ordem descartadas.");
  }

  function handleSaveDrawer() {
    const orderedIds = items.map((item) => item.id);
    startTransition(async () => {
      try {
        await reorderPlanItemsV1(eventId, orderedIds);
        invalidateEventPreview(eventId);
        toast.success("Cronograma salvo com sucesso!");
        setHasUnsavedReorder(false);
        setMobileEditDrawerOpen(false);
        setShowDiscardAlert(false);
        startTransition(() => router.refresh());
      } catch (error) {
        toastActionError({
          message: "Erro ao salvar cronograma.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleSaveDrawer(),
        });
      }
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const newItems = arrayMove(items, oldIndex, newIndex);
    setItems(newItems);

    if (mobileEditDrawerOpen) {
      setHasUnsavedReorder(true);
    } else {
      const orderedIds = newItems.map((item) => item.id);
      startTransition(async () => {
        try {
          await reorderPlanItemsV1(eventId, orderedIds);
          invalidateEventPreview(eventId);
        } catch (error) {
          toastActionError({
            message: "Erro ao reordenar cronograma.",
            description: getApiV1ErrorMessage(error),
          });
          setItems(planItems);
        }
      });
    }
  }

  function handleMove(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const newItems = arrayMove(items, index, targetIndex);
    setItems(newItems);

    if (mobileEditDrawerOpen) {
      setHasUnsavedReorder(true);
    } else {
      const orderedIds = newItems.map((item) => item.id);
      startTransition(async () => {
        try {
          await reorderPlanItemsV1(eventId, orderedIds);
          invalidateEventPreview(eventId);
        } catch (error) {
          toastActionError({
            message: "Erro ao reordenar.",
            description: getApiV1ErrorMessage(error),
          });
          setItems(planItems);
        }
      });
    }
  }

  function handleDelete(id: string) {
    setDeletingId(id);
    // Remoção otimista imediata na interface (0ms de latência percebida)
    setItems((prev) => prev.filter((item) => item.id !== id));
    startTransition(async () => {
      try {
        await deletePlanItemV1(id);
        invalidateEventPreview(eventId);
        toast.success("Item removido do cronograma.");
        startTransition(() => router.refresh());
      } catch (error) {
        toastActionError({
          message: "Erro ao excluir.",
          description: getApiV1ErrorMessage(error),
          onRetry: () => handleDelete(id),
        });
        setItems(planItems); // Rollback em caso de erro
      } finally {
        setDeletingId(null);
      }
    });
  }

  return {
    eventId,
    eventTitle,
    people,
    songs,
    catalog,
    canManage,
    isMobile,
    isPending,
    items,
    computedItems,
    totalPlanSeconds,
    diffSeconds,
    sensors,
    handleItemSaved,
    openEditDialog,
    handleEditDialogOpenChange,
    editingItem,
    editDialogOpen,
    deletingId,
    handleOpenSong,
    handleExportPdfDirect,
    handleExportPdfBackground,
    handleDragEnd,
    handleMove,
    handleDelete,
    mobileEditDrawerOpen,
    openMobileDrawer,
    handleCloseDrawerRequest,
    hasUnsavedReorder,
    handleSaveDrawer,
    handleDiscardChanges,
    showDiscardAlert,
    setShowDiscardAlert,
    selectedSongForDrawer,
    quickDrawerOpen,
    setQuickDrawerOpen,
    saveDialogOpen,
    setSaveDialogOpen,
    manageTemplatesOpen,
    setManageTemplatesOpen,
    clearDialogOpen,
    setClearDialogOpen,
    importDialogOpen,
    setImportDialogOpen,
  };
}

export type PlanEditorController = ReturnType<typeof usePlanEditor>;
