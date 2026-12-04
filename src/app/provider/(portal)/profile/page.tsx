import { connection } from "next/server";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/provider/session";
import {
  getProviderProfileExtras,
  parsePayout,
} from "@/lib/provider/account-queries";
import { ProviderProfileClient } from "@/components/provider/portal/ProviderProfileClient";

async function ProfileContent() {
  await connection();
  const { dbUser, provider } = await requireProvider();

  const [extras, workArea] = await Promise.all([
    getProviderProfileExtras(provider.id),
    provider.workAreaId
      ? prisma.location.findUnique({
          where: { id: provider.workAreaId },
          select: { address: true },
        })
      : Promise.resolve(null),
  ]);

  return (
    <ProviderProfileClient
      user={{
        firstName: dbUser.firstName,
        lastName: dbUser.lastName,
        email: dbUser.email,
        phoneNumber: dbUser.phoneNumber ?? "",
        avatarUrl: dbUser.avatarUrl,
        emailVerified: dbUser.emailVerified,
        phoneVerified: dbUser.phoneVerified,
      }}
      provider={{
        aboutMe: provider.aboutMe ?? "",
        operationalStatus: provider.operationalStatus,
        verificationStatus: provider.verificationStatus,
        rejectionReason: provider.rejectionReason,
        rating: provider.rating,
        totalReviews: provider.totalReviews,
        virtualBalance: Number(provider.virtualBalance), // Decimal -> number
        address: workArea?.address ?? null,
        payout: parsePayout(provider.payoutAccountInfo),
      }}
      extras={extras}
    />
  );
}

export default function ProviderProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl animate-pulse space-y-6">
          <div className="h-32 rounded-2xl bg-white" />
          <div className="h-64 rounded-2xl bg-white" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
