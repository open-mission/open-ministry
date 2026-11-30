import { PageSkeleton } from "@/components/ui/loading-state";

export default function TasksLoading() {
  return <PageSkeleton variant="list" label="Carregando tarefas" />;
}
