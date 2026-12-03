import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  UserManagementClient,
  type ManagedUserItem,
} from "@/components/admin/UserManagementClient";

export const instant = false;

interface AdminUsersPageProps {
  searchParams: Promise<{ q?: string; status?: string }>;
}

async function UsersContent({ searchParams }: AdminUsersPageProps) {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const resolvedParams = await searchParams;

  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      provider: {
        select: {
          verificationStatus: true,
          _count: {
            select: { ordersReceived: true },
          },
        },
      },
      homeowner: {
        select: {
          _count: {
            select: { hiredServicesHistory: true },
          },
        },
      },
    },
  });

  const serializedUsers: ManagedUserItem[] = users.map((u) => {
    const homeownerOrders = u.homeowner?._count.hiredServicesHistory ?? 0;
    const providerOrders = u.provider?._count.ordersReceived ?? 0;

    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      phoneNumber: u.phoneNumber,
      avatarUrl: u.avatarUrl,
      role: u.role,
      status: u.status,
      banReason: u.banReason,
      emailVerified: u.emailVerified,
      phoneVerified: u.phoneVerified,
      createdAt: u.createdAt.toISOString(),
      providerVerificationStatus: u.provider?.verificationStatus ?? null,
      ordersCount: homeownerOrders + providerOrders,
    };
  });

  return (
    <UserManagementClient
      users={serializedUsers}
      currentAdminId={admin.userId}
      currentAdminRole={admin.role}
      initialQuery={resolvedParams.q ?? ""}
      initialStatusFilter={resolvedParams.status ?? "ALL"}
    />
  );
}

export default function AdminUsersPage(props: AdminUsersPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-12 w-72 rounded-xl bg-white" />
          <div className="h-16 rounded-2xl bg-white" />
          <div className="h-96 rounded-2xl bg-white" />
        </div>
      }
    >
      <UsersContent searchParams={props.searchParams} />
    </Suspense>
  );
}