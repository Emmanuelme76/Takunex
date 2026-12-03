import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";
import { logoutUser } from "@/actions/auth.actions";

export const instant = false;

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(iso));
}

async function RestrictedAccountContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: {
      notifications: {
        orderBy: { createdAt: "desc" },
        take: 5,
      },
    },
  });

  if (!dbUser) {
    redirect("/login");
  }

  // Si su cuenta ya está ACTIVE, lo regresamos a su dashboard correspondiente
  if (dbUser.status === "ACTIVE") {
    if (dbUser.role === "ADMIN" || dbUser.role === "SUPER_ADMIN") {
      redirect("/admin/dashboard");
    }
    if (dbUser.role === "PROVIDER") {
      redirect("/provider/dashboard");
    }
    redirect("/homeowner/dashboard");
  }

  const metaSuspendedUntil =
    typeof user.app_metadata?.suspended_until === "string"
      ? user.app_metadata.suspended_until
      : null;

  const moderationNotif = dbUser.notifications.find((n) => {
    const meta = n.metadata as Record<string, unknown> | null;
    return meta?.category === "ACCOUNT_MODERATION";
  });

  const notifSuspendedUntil =
    moderationNotif?.metadata &&
    typeof (moderationNotif.metadata as Record<string, unknown>)
      .suspendedUntil === "string"
      ? ((moderationNotif.metadata as Record<string, unknown>)
          .suspendedUntil as string)
      : null;

  const suspendedUntilIso = metaSuspendedUntil ?? notifSuspendedUntil;
  const isSuspended = dbUser.status === "SUSPENDED";
  const isBanned = dbUser.status === "BANNED";

  async function handleSignOutAction() {
    "use server";
    await logoutUser();
    redirect("/login");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-tx-canvas p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-md">
        {/* Cabecera azul marino Takunex (mismo tono que el sidebar del dashboard) */}
        <div className="flex items-center justify-between bg-tx-navy px-8 py-6 text-white">
          <img
            src="/logo-tx.svg"
            alt="Takunex"
            className="h-12 w-auto object-contain"
          />
          <span
            className={`rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${
              isSuspended
                ? "bg-amber-400 text-tx-ink"
                : "bg-red-600 text-white"
            }`}
          >
            {isSuspended
              ? "Account Suspended"
              : isBanned
                ? "Account Banned"
                : "Account Deactivated"}
          </span>
        </div>

        {/* Contenido */}
        <div className="space-y-5 p-8">
          <div>
            <h1 className="text-2xl font-extrabold text-tx-black">
              {isSuspended
                ? "Your account is temporarily suspended"
                : isBanned
                  ? "Your account has been permanently banned"
                  : "Your account has been deactivated"}
            </h1>
            <p className="mt-1 text-xs text-tx-gray-dark">
              Hello,{" "}
              <span className="font-bold text-tx-ink">
                {dbUser.firstName} {dbUser.lastName}
              </span>{" "}
              ({dbUser.email}). Access to platform services is currently
              restricted.
            </p>
          </div>

          {/* Motivo registrado */}
          <div className="rounded-2xl border border-tx-gray-light bg-tx-canvas/60 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-tx-gray-muted">
              Administrative Reason
            </p>
            <p className="mt-1.5 text-sm font-semibold text-tx-black">
              {dbUser.banReason ||
                "Violation of Takunex platform terms and community guidelines."}
            </p>
          </div>

          {/* Fecha de levantamiento (si es SUSPENDED) o Soporte (si es BANNED) */}
          {isSuspended ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-bold text-amber-900">
                Suspension Lift Date
              </p>
              <p className="mt-1 text-sm font-extrabold text-tx-navy">
                {suspendedUntilIso
                  ? formatDateTime(suspendedUntilIso)
                  : "Pending administrative review"}
              </p>
              <p className="mt-1.5 text-xs text-amber-800">
                Once this date passes or an administrator lifts the restriction,
                you will regain full access to your Takunex account.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4">
              <p className="text-xs font-bold text-red-900">
                Permanent Restriction &amp; Appeals
              </p>
              <p className="mt-1 text-xs text-red-800">
                This restriction is permanent unless overturned after an
                official appeal. If you believe this decision was made in error,
                please contact our support team at{" "}
                <a
                  href="mailto:support@takunex.com?subject=Account%20Ban%20Appeal"
                  className="font-extrabold underline"
                >
                  support@takunex.com
                </a>
                .
              </p>
            </div>
          )}

          <form action={handleSignOutAction} className="pt-2">
            <button
              type="submit"
              className="w-full rounded-full bg-tx-navy px-6 py-3 text-sm font-bold text-white transition hover:bg-tx-ink cursor-pointer"
            >
              Sign out and return to login
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function AccountRestrictedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-tx-canvas p-4">
          <div className="h-72 w-full max-w-lg animate-pulse rounded-3xl bg-white" />
        </div>
      }
    >
      <RestrictedAccountContent />
    </Suspense>
  );
}