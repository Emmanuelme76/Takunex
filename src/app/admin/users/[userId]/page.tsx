import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  UserProfileClient,
  type UserProfileDetail,
} from "@/components/admin/UserProfileClient";

export const instant = false;

interface AdminUserDetailPageProps {
  params: Promise<{ userId?: string; id?: string }>;
}

async function UserDetailContent({ params }: AdminUserDetailPageProps) {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const resolvedParams = await params;
  const targetId = resolvedParams.userId ?? resolvedParams.id;

  if (!targetId || targetId === "undefined") {
    notFound();
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetId },
    include: {
      homeowner: {
        include: {
          reviewsWritten: {
            where: { isDeleted: false },
            orderBy: { feedbackDate: "desc" },
            include: {
              target: {
                include: {
                  user: { select: { firstName: true, lastName: true } },
                },
              },
              order: {
                include: {
                  service: { select: { title: true } },
                },
              },
            },
          },
        },
      },
      provider: {
        include: {
          reviewsReceived: {
            where: { isDeleted: false },
            orderBy: { feedbackDate: "desc" },
            include: {
              author: {
                include: {
                  user: { select: { firstName: true, lastName: true } },
                },
              },
              order: {
                include: {
                  service: { select: { title: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!targetUser) {
    notFound();
  }

  const serializedProfile: UserProfileDetail = {
    id: targetUser.id,
    firstName: targetUser.firstName,
    lastName: targetUser.lastName,
    email: targetUser.email,
    phoneNumber: targetUser.phoneNumber,
    avatarUrl: targetUser.avatarUrl,
    role: targetUser.role,
    status: targetUser.status,
    banReason: targetUser.banReason,
    hasHomeownerProfile: Boolean(targetUser.homeowner),
    hasProviderProfile: Boolean(targetUser.provider),
    createdAt: targetUser.createdAt.toISOString(),
    submittedReviews: (targetUser.homeowner?.reviewsWritten ?? []).map((r) => ({
      id: r.id,
      starRating: r.starRating,
      comment: r.comment,
      createdAt: r.feedbackDate.toISOString(),
      counterpartyName: `${r.target.user.firstName} ${r.target.user.lastName}`,
      serviceTitle: r.order.service.title,
    })),
    receivedReviews: (targetUser.provider?.reviewsReceived ?? []).map((r) => ({
      id: r.id,
      starRating: r.starRating,
      comment: r.comment,
      createdAt: r.feedbackDate.toISOString(),
      counterpartyName: `${r.author.user.firstName} ${r.author.user.lastName}`,
      serviceTitle: r.order.service.title,
    })),
  };

  return (
    <UserProfileClient
      profile={serializedProfile}
      currentAdminId={admin.userId}
      currentAdminRole={admin.role}
    />
  );
}

export default function AdminUserDetailPage(props: AdminUserDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-80 rounded-2xl bg-white lg:col-span-2" />
            <div className="h-80 rounded-2xl bg-white" />
          </div>
        </div>
      }
    >
      <UserDetailContent params={props.params} />
    </Suspense>
  );
}