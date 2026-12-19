"use client";

import { invalidateSchedule } from "@/features/events/components/invalidate-event-preview";
import { useState } from "react";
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
    setSendingDepartmentId(departmentId);

    try {
      const result = await sendDepartmentScheduleMessagesAction(
        eventId,
        departmentId,
      );

      if (!result.ok) {
        toast.error(result.error ?? "Não foi possível enfileirar as mensagens.");
        return;
      }

      if (result.queued === 0) {
        toast.info(
          result.skipped
            ? "Todo mundo desta equipe já recebeu a mensagem deste culto."
            : "Ninguém desta equipe tem WhatsApp cadastrado.",
        );
        return;
      }

      toast.success(
        result.queued === 1
          ? "1 mensagem na fila. O envio começa em instantes."
          : `${result.queued} mensagens na fila, uma de cada vez.`,
      );
    } finally {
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
                    <Button
                      type="button"
                      size="sm"
                      className="h-11 gap-1 px-2 text-[0.8125rem] sm:h-8"
                      title="Salvar a escala e enviar o WhatsApp para as pessoas escaladas, uma mensagem de cada vez"
                      disabled={isSending}
                      onClick={() => handleSendMessages(department.id)}
                    >
                      {isSending ? (
                        <Loader2Icon className="size-3.5 animate-spin" />
                      ) : (
                        <SendIcon className="size-3.5" />
                      )}
                      <span className="hidden sm:inline">
                        {isSending ? "Enviando" : "Salvar"}
                      </span>
                      <span className="sr-only sm:hidden">
                        Salvar e enviar mensagens da escala
                      </span>
                    </Button>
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
