import { PageSkeleton } from "@/components/ui/loading-state";

export default function AppHomeLoading() {
  return (
    <PageSkeleton
      variant="desktop-overview"
      label="Carregando início"
    />
  );
}
