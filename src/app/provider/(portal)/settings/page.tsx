import { connection } from "next/server";
import { Suspense } from "react";
import { requireProvider } from "@/lib/provider/session";
import { formatDate } from "@/lib/provider/account-queries";
import { ProviderSettingsClient } from "@/components/provider/portal/ProviderSettingsClient";

async function SettingsContent() {
  await connection();
  const { dbUser, provider } = await requireProvider();

  return (
    <ProviderSettingsClient
      email={dbUser.email}
      role={dbUser.role}
      verificationStatus={provider.verificationStatus}
      createdAtLabel={formatDate(dbUser.createdAt)}
    />
  );
}

export default function ProviderSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl animate-pulse space-y-6">
          <div className="h-32 rounded-2xl bg-white" />
          <div className="h-48 rounded-2xl bg-white" />
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
