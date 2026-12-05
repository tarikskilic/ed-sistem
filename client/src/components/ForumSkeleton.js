export function ForumAramaSkeleton() {
  return (
    <div className="card mb-6 animate-pulse p-4 space-y-3">
      <div className="h-4 w-48 rounded bg-white/10" />
      <div className="h-10 w-full rounded-lg bg-white/10" />
      <div className="flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-7 w-16 rounded-full bg-white/10" />
        ))}
      </div>
    </div>
  );
}

export function ForumKonuListeSkeleton({ adet = 6 }) {
  return (
    <ul className="space-y-2">
      {Array.from({ length: adet }, (_, i) => (
        <li key={i} className="card animate-pulse px-4 py-3">
          <div className="h-4 w-3/4 rounded bg-white/10" />
          <div className="mt-2 h-3 w-1/3 rounded bg-white/10" />
        </li>
      ))}
    </ul>
  );
}

export function ForumDetaySkeleton() {
  return (
    <div className="card animate-pulse space-y-4 p-4">
      <div className="h-5 w-2/3 rounded bg-white/10" />
      <div className="h-3 w-1/4 rounded bg-white/10" />
      {[1, 2].map((i) => (
        <div key={i} className="rounded-lg border border-white/10 p-3 space-y-2">
          <div className="h-3 w-24 rounded bg-white/10" />
          <div className="h-4 w-full rounded bg-white/10" />
          <div className="h-4 w-5/6 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export function ForumBenzerSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div key={i} className="card animate-pulse px-4 py-3">
          <div className="h-4 w-2/3 rounded bg-white/10" />
          <div className="mt-2 h-3 w-full rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}
