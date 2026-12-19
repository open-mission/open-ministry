"use client";

import { invalidateSchedule } from "@/features/events/components/invalidate-event-preview";
import { useRef, useState } from "react";
import Link from "next/link";
import {
  CopyIcon,
  CrownIcon,
  Loader2Icon,
  SendIcon,
} from "lucide-react";
import { toast } from "sonner";

import {
  copyLastScaleAction,
  sendDepartmentScheduleMessagesAction,
} from "@/app/actions/events";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getQueryClient } from "@/components/providers/query-provider";
import { whatsappLogKeys } from "@/hooks/use-whatsapp-logs";
import { ResponsiveAlertDialog } from "@/components/app/responsive-alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AddAssignmentDialog } from "@/features/events/components/add-assignment-dialog";
import { InlineAssignmentPicker } from "@/features/events/components/inline-assignment-picker";
import { RemoveAssignmentButton } from "@/features/events/components/remove-assignment-button";
import type { EventTeamsData } from "@openministry/core";
import { getInitials } from "@/lib/format";
import {
  personDisplayEmail,
  personDisplayImage,
  personDisplayName,
  type PersonLike,
} from "@/lib/person-format";

export type ScheduleAssignment = {
  id: string;
  departmentId: string;
  functionId: string;
  personId: string;
  person: PersonLike;
  function: { name: string };
};

export function ScheduleEditor({
  eventId,
  departments,
  assignments,
  currentUserId,
  isAdmin,
  unavailablePeopleMap,
  onAddAssignment,
  onRemoveAssignment,
  onRestoreAssignment,
}: {
  eventId: string;
  departments: EventTeamsData["departments"];
  assignments: readonly ScheduleAssignment[];
  currentUserId: string;
  isAdmin: boolean;
  unavailablePeopleMap?: Record<
    string,
    { isBlocked: boolean; reason?: string | null }
  >;
  onAddAssignment: (assignment: ScheduleAssignment) => void;
  onRemoveAssignment: (assignmentId: string) => void;
  onRestoreAssignment: (assignment: ScheduleAssignment) => void;
}) {
  const [copyingDepartmentId, setCopyingDepartmentId] = useState<string | null>(
    null,
  );
  const [sendingDepartmentId, setSendingDepartmentId] = useState<
    string | null
  >(null);
  const [confirmDepartmentId, setConfirmDepartmentId] = useState<string | null>(
    null,
  );
  const sendingDepartmentRef = useRef<string | null>(null);
  const [includePreviousRecipients, setIncludePreviousRecipients] = useState(false);

  const handleCopyLastScale = async (departmentId: string) => {
    setCopyingDepartmentId(departmentId);

    try {
      const result = await copyLastScaleAction(eventId, departmentId);

      if (!result.ok) {
        toast.error(result.error ?? "Não foi possível copiar a escala.");
        return;
      }

      if (!result.assignments || result.assignments.length === 0) {
        toast.info("Nenhuma pessoa nova para copiar do último encontro.");
        return;
      }

      for (const assignment of result.assignments) {
        onAddAssignment(assignment);
      }

      invalidateSchedule(eventId);
      void getQueryClient().invalidateQueries({ queryKey: whatsappLogKeys.all });
      const copiedCount = result.copiedCount ?? result.assignments.length;
      toast.success(
        copiedCount === 1
          ? "1 pessoa copiada do último encontro."
          : `${copiedCount} pessoas copiadas do último encontro.`,
      );
    } finally {
      setCopyingDepartmentId(null);
    }
  };

  const handleSendMessages = async (departmentId: string) => {
    if (sendingDepartmentRef.current) return;
    const mode = includePreviousRecipients ? "all" : "pending";
    sendingDepartmentRef.current = departmentId;
    setSendingDepartmentId(departmentId);
    setConfirmDepartmentId(null);
    setIncludePreviousRecipients(false);

    try {
      const result = await sendDepartmentScheduleMessagesAction(
        eventId,
        departmentId,
        mode,
      );

      void getQueryClient().invalidateQueries({ queryKey: whatsappLogKeys.all });

      if (!result.ok) {
        toast.error(result.error ?? "Não foi possível enfileirar as mensagens.");
        return;
      }

      const queued = result.queued ?? 0;
      const skipped = result.skipped ?? 0;
      const failed = result.failed ?? 0;
      const missingPhone = result.missingPhone ?? 0;
      const summary = `${queued} na fila · ${skipped} ignoradas · ${failed} falhas (${missingPhone} sem telefone)`;
      if (failed > 0) toast.error(`Resultado do reenvio: ${summary}.`);
      else if (queued === 0) toast.info(`Resultado do reenvio: ${summary}.`);
      else toast.success(`Resultado do reenvio: ${summary}. O envio começa em instantes.`);
    } catch {
      toast.error(
        "N\u00e3o foi poss\u00edvel reenviar as mensagens pendentes. Tente novamente.",
      );
    } finally {
      sendingDepartmentRef.current = null;
      setSendingDepartmentId(null);
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {departments.map((department) => {
        const departmentAssignments = assignments.filter(
          (assignment) => assignment.departmentId === department.id,
        );
        const filledFunctions = new Set(
          departmentAssignments.map((assignment) => assignment.functionId),
        ).size;
        const leaders = department.members.filter((member) => member.isLeader);
        const canManage =
          isAdmin ||
          department.members.some(
            (member) =>
              member.person?.userId === currentUserId && member.isLeader,
          );
        const memberOptions = department.members
          .map((member) => ({
            id: member.personId,
            name: personDisplayName(member.person),
            email: personDisplayEmail(member.person),
            image: personDisplayImage(member.person),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        const isCopying = copyingDepartmentId === department.id;
        const isSending = sendingDepartmentId === department.id;

        return (
          <Card key={department.id}>
            <CardHeader className="flex flex-wrap flex-row items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <CardTitle className="font-heading text-lg tracking-tight">
                  <Link
                    href={`/departments/${department.id}`}
                    prefetch={true}
                    className="underline-offset-4 hover:underline"
                  >
                    {department.name}
                  </Link>
                </CardTitle>
                <CardDescription className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.8125rem]">
                  <span className="inline-flex items-center gap-1">
                    <CrownIcon className="size-3 text-accent-foreground" />
                    {leaders.length === 0
                      ? "Sem líder definido"
                      : leaders
                          .map((leader) => personDisplayName(leader.person))
                          .join(", ")}
                  </span>
                  {department.functions.length > 0 ? (
                    <>
                      <span aria-hidden className="text-border">
                        ·
                      </span>
                      <span>
                        {filledFunctions} de {department.functions.length}{" "}
                        funções cobertas
                      </span>
                    </>
                  ) : null}
                </CardDescription>
              </div>

              {canManage && department.functions.length > 0 ? (
                <div className="flex items-center gap-1">
                  {departmentAssignments.length > 0 ? (
                    <ResponsiveAlertDialog
                      open={confirmDepartmentId === department.id}
                      onOpenChange={(open) => {
                        setIncludePreviousRecipients(false);
                        setConfirmDepartmentId(open ? department.id : null);
                      }}
                      trigger={
                        <Button
                          type="button"
                          size="sm"
                          className="h-11 min-h-11 gap-1 px-2 text-[0.8125rem] sm:h-8 sm:min-h-8"
                          aria-label={`Reenviar mensagens via WhatsApp para ${department.name}`}
                          disabled={Boolean(sendingDepartmentId)}
                        >
                          {isSending ? (
                            <Loader2Icon className="size-3.5 animate-spin" />
                          ) : (
                            <SendIcon className="size-3.5" />
                          )}
                          <span>{isSending ? "Enviando" : "Reenviar"}</span>
                        </Button>
                      }
                      icon={<SendIcon className="size-5" />}
                      title={`Reenviar mensagens de ${department.name}?`}
                      description={
                        <span className="block space-y-3">
                          <span className="block">
                            {includePreviousRecipients
                              ? "Todas as pessoas da equipe que têm telefone podem receber a mensagem novamente. Quem está na fila ou com envio em andamento será ignorado."
                              : "Vamos reenviar apenas para quem ainda não recebeu ou teve falha. Quem já recebeu, está na fila ou com envio em andamento será ignorado."}{" "}
                            As mensagens selecionadas serão enviadas novamente.
                          </span>
                          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-santuario-linha px-3 text-sm text-santuario-tinta">
                            <Checkbox
                              checked={includePreviousRecipients}
                              onCheckedChange={(checked) =>
                                setIncludePreviousRecipients(checked === true)
                              }
                              aria-label="Incluir pessoas que já receberam"
                              disabled={isSending}
                            />
                            Incluir quem já recebeu
                          </label>
                        </span>
                      }
                      cancelLabel="Cancelar"
                      confirmLabel={
                        includePreviousRecipients
                          ? "Reenviar para todos"
                          : "Reenviar pendentes"
                      }
                      pending={isSending}
                      onConfirm={() => void handleSendMessages(department.id)}
                    />
                  ) : null}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1 px-2 text-[0.8125rem] text-muted-foreground hover:text-foreground"
                    title="Copiar a escala do último encontro em que este departamento atuou"
                    disabled={isCopying}
                    onClick={() => handleCopyLastScale(department.id)}
                  >
                    {isCopying ? (
                      <Loader2Icon className="size-3.5 animate-spin" />
                    ) : (
                      <CopyIcon className="size-3.5" />
                    )}
                    <span className="hidden sm:inline">Copiar</span>
                    <span className="sr-only sm:hidden">
                      Copiar escala do último encontro
                    </span>
                  </Button>

                  <AddAssignmentDialog
                    eventId={eventId}
                    departmentId={department.id}
                    departmentName={department.name}
                    functions={department.functions.map(
                      (departmentFunction) => ({
                        id: departmentFunction.id,
                        name: departmentFunction.name,
                      }),
                    )}
                    members={memberOptions}
                    assignments={departmentAssignments.map((assignment) => ({
                      functionId: assignment.functionId,
                      personId: assignment.personId,
                    }))}
                    unavailablePeopleMap={unavailablePeopleMap}
                    onAssignmentAdded={onAddAssignment}
                    onAssignmentRollback={onRemoveAssignment}
                  />
                </div>
              ) : null}
            </CardHeader>

            <CardContent className="space-y-3">
              {canManage && department.members.length === 0 ? (
                <div className="rounded-lg border border-dashed px-3 py-2 text-[0.8125rem] leading-relaxed text-muted-foreground">
                  Nenhuma pessoa neste departamento ainda.{" "}
                  <Link
                    href={`/departments/${department.id}`}
                    prefetch={true}
                    className="font-medium text-foreground underline underline-offset-4"
                  >
                    Adicionar pessoas
                  </Link>
                  .
                </div>
              ) : null}

              {department.functions.length === 0 ? (
                <div className="rounded-lg border border-dashed px-4 py-6 text-center text-[0.8125rem] leading-relaxed text-muted-foreground">
                  {canManage ? (
                    <>
                      Nenhuma função cadastrada.{" "}
                      <Link
                        href={`/departments/${department.id}`}
                        prefetch={true}
                        className="font-medium text-foreground underline underline-offset-4"
                      >
                        Configurar funções
                      </Link>
                      .
                    </>
                  ) : (
                    "Nenhuma função cadastrada neste departamento."
                  )}
                </div>
              ) : (
                department.functions.map((departmentFunction) => {
                  const functionAssignments = departmentAssignments.filter(
                    (assignment) =>
                      assignment.functionId === departmentFunction.id,
                  );

                  return (
                    <div key={departmentFunction.id} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <p className="text-sm font-medium">
                            {departmentFunction.name}
                          </p>
                          <span className="text-[0.8125rem] whitespace-nowrap text-muted-foreground">
                            {functionAssignments.length === 0
                              ? "vazio"
                              : functionAssignments.length === 1
                                ? "1 pessoa"
                                : `${functionAssignments.length} pessoas`}
                          </span>
                        </div>

                        {canManage ? (
                          <InlineAssignmentPicker
                            eventId={eventId}
                            departmentId={department.id}
                            functionId={departmentFunction.id}
                            functionName={departmentFunction.name}
                            members={memberOptions}
                            assignedPersonIds={functionAssignments.map(
                              (assignment) => assignment.personId,
                            )}
                            unavailablePeopleMap={unavailablePeopleMap}
                            label={
                              functionAssignments.length === 0
                                ? "Escalar"
                                : "Adicionar"
                            }
                            onAdded={onAddAssignment}
                          />
                        ) : null}
                      </div>

                      {functionAssignments.length === 0 ? (
                        <p className="text-[0.8125rem] text-muted-foreground">
                          Ninguém escalado ainda.
                        </p>
                      ) : (
                        <ul
                          className="flex flex-wrap gap-1.5"
                          aria-label={`Pessoas escaladas em ${departmentFunction.name}`}
                        >
                          {functionAssignments.map((assignment) => (
                            <li
                              key={assignment.id}
                              className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-0.5 pr-1 pl-0.5 text-[0.8125rem] text-secondary-foreground"
                            >
                              <Avatar className="size-6">
                                <AvatarImage
                                  src={
                                    personDisplayImage(assignment.person) ??
                                    undefined
                                  }
                                  alt={personDisplayName(assignment.person)}
                                />
                                <AvatarFallback className="bg-primary/10 text-[11px] font-medium text-primary">
                                  {getInitials(
                                    personDisplayName(assignment.person),
                                  )}
                                </AvatarFallback>
                              </Avatar>
                              <span className="max-w-40 truncate">
                                {personDisplayName(assignment.person)}
                              </span>
                              {canManage ? (
                                <RemoveAssignmentButton
                                  eventId={eventId}
                                  assignmentId={assignment.id}
                                  userName={personDisplayName(
                                    assignment.person,
                                  )}
                                  functionName={departmentFunction.name}
                                  onRemove={() =>
                                    onRemoveAssignment(assignment.id)
                                  }
                                  onRollback={() =>
                                    onRestoreAssignment(assignment)
                                  }
                                />
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
