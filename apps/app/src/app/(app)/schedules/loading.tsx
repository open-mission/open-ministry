import { PageSkeleton } from "@/components/ui/loading-state";

export default function SchedulesLoading() {
  return <PageSkeleton variant="list" label="Carregando escalas" />;
}
