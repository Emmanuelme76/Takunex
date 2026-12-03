import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import { AdminShell } from "@/components/admin/AdminShell";

async function AuthenticatedAdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const pendingKycCount = await prisma.provider.count({
    where: {
      verificationStatus: "PENDING_VERIFICATION",
      user: {
        role: { notIn: ["ADMIN", "SUPER_ADMIN"] },
        status: { not: "DELETED" },
        deletedAt: null,
      },
    },
  });

  return (
    <AdminShell
      userName={admin.fullName}
      userEmail={admin.email}
      role={admin.role}
      avatarUrl={admin.avatarUrl}
      pendingKycCount={pendingKycCount}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <AdminShell userName="Loading..." userEmail="" role="ADMIN">
          <div className="mx-auto max-w-6xl animate-pulse space-y-6">
            <div className="h-36 rounded-3xl bg-white/70" />
            <div className="h-64 rounded-2xl bg-white/70" />
          </div>
        </AdminShell>
      }
    >
      <AuthenticatedAdminShell>{children}</AuthenticatedAdminShell>
    </Suspense>
  );
}