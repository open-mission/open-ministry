import { PageSkeleton } from "@/components/ui/loading-state";

export default function SongsLoading() {
  return <PageSkeleton variant="list" label="Carregando músicas" />;
}
