import { Suspense } from "react";
import { Sidebar } from "@/components/provider/portal/Sidebar";
import { Topbar } from "@/components/provider/portal/Topbar";

export default function ProviderPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-tx-canvas">
      <Suspense fallback={<aside className="hidden w-56 shrink-0 bg-tx-ink md:block" />}>
        <Sidebar />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="h-16 bg-tx-navy" />}>
          <Topbar />
        </Suspense>
        <main className="relative flex-1 p-4 pb-24 md:p-8 md:pb-8">{children}</main>
      </div>
    </div>
  );
}