import { Skeleton } from "#components/_ui/skeleton.tsx";
import { PageShell } from "#components/page-shell/page-shell.tsx";

export default function CalendarLoading() {
  return (
    <PageShell className="relative z-10 flex min-h-screen flex-col bg-transparent">
      <div className="mx-auto flex w-full max-w-600 flex-col gap-6">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-9 w-40 rounded-md" />
        </div>
        <Skeleton className="h-[65vh] w-full rounded-2xl" />
      </div>
    </PageShell>
  );
}
