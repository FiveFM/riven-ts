import { Skeleton } from "#components/_ui/skeleton.tsx";

export default function SettingsLoading() {
  return (
    <div className="flex flex-col gap-6 py-4">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  );
}
