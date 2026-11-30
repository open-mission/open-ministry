import { PageSkeleton } from "@/components/ui/loading-state";

export default function JobsLoading() {
  return <PageSkeleton variant="list" label="Carregando tarefas em segundo plano" />;
}
