import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  AuditLogsClient,
  type AdminDirectoryItem,
  type SerializedAuditLogItem,
} from "@/components/admin/AuditLogsClient";

export const instant = false;

async function AuditLogsContent() {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const [adminRecords, rawLogs] = await Promise.all([
    prisma.administrator.findMany({
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
            role: true,
            status: true,
          },
        },
        _count: {
          select: { auditLogs: true },
        },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 250,
      include: {
        admin: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
                role: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const serializedAdmins: AdminDirectoryItem[] = adminRecords
    .filter(
      (rec) => rec.user.role === "ADMIN" || rec.user.role === "SUPER_ADMIN"
    )
    .map((rec) => ({
      userId: rec.user.id,
      administratorId: rec.id,
      firstName: rec.user.firstName,
      lastName: rec.user.lastName,
      email: rec.user.email,
      avatarUrl: rec.user.avatarUrl,
      role: rec.user.role as "ADMIN" | "SUPER_ADMIN",
      status: rec.user.status,
      actionsCount: rec._count.auditLogs,
    }))
    .sort((a, b) => (a.role === "SUPER_ADMIN" ? -1 : b.role === "SUPER_ADMIN" ? 1 : 0));

  const serializedLogs: SerializedAuditLogItem[] = rawLogs.map((log) => ({
    id: log.id,
    action: log.action,
    targetId: log.targetId,
    details: log.details,
    createdAt: log.createdAt.toISOString(),
    adminName: `${log.admin.user.firstName} ${log.admin.user.lastName}`,
    adminEmail: log.admin.user.email,
    adminRole:
      log.admin.user.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN",
  }));

  return (
    <AuditLogsClient
      admins={serializedAdmins}
      logs={serializedLogs}
      currentAdminRole={admin.role}
    />
  );
}

export default function AdminAuditLogsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="h-44 rounded-2xl bg-white" />
          <div className="h-80 rounded-2xl bg-white" />
        </div>
      }
    >
      <AuditLogsContent />
    </Suspense>
  );
}