import { Skeleton } from "#components/_ui/skeleton.tsx";
import { PageShell } from "#components/page-shell/page-shell.tsx";

export default function DashboardLoading() {
  return (
    <PageShell className="relative z-10 flex min-h-screen flex-col bg-transparent">
      <div className="mx-auto flex w-full max-w-600 flex-col gap-6">
        <Skeleton className="h-10 w-48" />
        <div
          className="
            grid grid-cols-2 gap-4
            lg:grid-cols-4
          "
        >
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 rounded-xl" />
          ))}
        </div>
        <div
          className="
            grid grid-cols-1 gap-6
            lg:grid-cols-2
          "
        >
          <Skeleton className="h-80 rounded-xl" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    </PageShell>
  );
}
