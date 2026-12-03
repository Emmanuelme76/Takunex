import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  KycVerificationsClient,
  type ProviderKycApplicationItem,
} from "@/components/admin/KycVerificationsClient";

export const instant = false;

async function VerificationsContent() {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const [providers, categories] = await Promise.all([
    prisma.provider.findMany({
      where: {
        user: {
          role: { notIn: ["ADMIN", "SUPER_ADMIN"] },
          status: { not: "DELETED" },
          deletedAt: null,
        },
      },
      orderBy: [{ updatedAt: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phoneNumber: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
        workArea: {
          select: {
            address: true,
            city: true,
            state: true,
          },
        },
        documents: {
          orderBy: { uploadedAt: "desc" },
        },
        offeredServices: {
          include: {
            category: {
              select: { id: true, name: true },
            },
          },
        },
      },
    }),
    prisma.serviceCategory.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const serializedApplications: ProviderKycApplicationItem[] = providers.map(
    (p) => {
      const locationParts = [p.workArea?.city, p.workArea?.state].filter(
        Boolean
      );
      const locationLabel =
        locationParts.length > 0
          ? locationParts.join(", ")
          : (p.workArea?.address ?? "No location registered");

      return {
        id: p.id,
        aboutMe: p.aboutMe,
        payoutAccountInfo: p.payoutAccountInfo,
        locationLabel,
        verificationStatus: p.verificationStatus,
        rejectionReason: p.rejectionReason,
        updatedAt: p.updatedAt.toISOString(),
        user: {
          id: p.user.id,
          firstName: p.user.firstName,
          lastName: p.user.lastName,
          email: p.user.email,
          phoneNumber: p.user.phoneNumber,
          avatarUrl: p.user.avatarUrl,
          createdAt: p.user.createdAt.toISOString(),
        },
        categoryIds: Array.from(
          new Set(p.offeredServices.map((s) => s.category.id))
        ),
        documents: p.documents.map((doc) => ({
          id: doc.id,
          type: doc.type,
          storagePath: doc.storagePath,
          uploadedAt: doc.uploadedAt.toISOString(),
        })),
      };
    }
  );

  return (
    <KycVerificationsClient
      applications={serializedApplications}
      allCategories={categories}
    />
  );
}

export default function AdminVerificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-12 w-64 rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-32 rounded-2xl bg-white lg:col-span-2" />
            <div className="h-14 rounded-2xl bg-white" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-72 rounded-2xl bg-white lg:col-span-2" />
            <div className="h-72 rounded-2xl bg-white" />
          </div>
        </div>
      }
    >
      <VerificationsContent />
    </Suspense>
  );
}