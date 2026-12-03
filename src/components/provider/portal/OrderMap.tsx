// OrderMap.tsx
"use client";

import dynamic from "next/dynamic";

const ReadOnlyMap = dynamic(() => import("./ReadOnlyMap"), {
  ssr: false,
  loading: () => <div className="h-48 animate-pulse rounded-2xl bg-tx-gray-light" />,
});

export function OrderMap({ lat, lng }: { lat: number | null; lng: number | null }) {
  if (lat === null || lng === null) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl bg-tx-canvas px-4 text-center text-xs text-tx-gray-dark">
        Exact location not available.
      </div>
    );
  }
  return <ReadOnlyMap lat={lat} lng={lng} />;
}