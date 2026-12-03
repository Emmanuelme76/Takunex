import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";

export const instant = false;

interface AdminDashboardPageProps {
  searchParams: Promise<{ range?: string }>;
}

interface MonthlyBarPoint {
  monthKey: string;
  label: string;
  income: number;
  commissions: number;
}

function formatWholeCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function formatInt(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function getRangeCutoffDate(range: string): Date | null {
  const now = Date.now();
  if (range === "7d") return new Date(now - 7 * 24 * 60 * 60 * 1000);
  if (range === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  if (range === "6m") return new Date(now - 180 * 24 * 60 * 60 * 1000);
  return null;
}

function getRangeSubtitle(range: string): string {
  if (range === "7d") return "last 7 days";
  if (range === "30d") return "last month";
  if (range === "6m") return "last 6 months";
  return "all time";
}

function buildLastSevenMonthsSeries(
  transactions: Array<{
    transactionDate: Date;
    totalAmount: unknown;
    platformComission: unknown;
  }>
): MonthlyBarPoint[] {
  const now = new Date();
  const buckets: MonthlyBarPoint[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("en-US", { month: "short" }).format(d);
    buckets.push({
      monthKey,
      label,
      income: 0,
      commissions: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.monthKey, b]));

  for (const tx of transactions) {
    const dt = new Date(tx.transactionDate);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const target = bucketMap.get(key);
    if (target) {
      target.income += Number(tx.totalAmount ?? 0);
      target.commissions += Number(tx.platformComission ?? 0);
    }
  }

  return buckets;
}

function getInitials(firstName: string, lastName: string): string {
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase() || "TX";
}

async function GlobalMetricsContent({
  searchParams,
}: AdminDashboardPageProps) {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const resolvedParams = await searchParams;
  const activeRange = resolvedParams.range ?? "30d";
  const cutoffDate = getRangeCutoffDate(activeRange);
  const sevenMonthsAgo = new Date(
    new Date().getFullYear(),
    new Date().getMonth() - 6,
    1
  );

  const nonAdminProviderUserFilter = {
    role: { notIn: ["ADMIN", "SUPER_ADMIN"] as ("ADMIN" | "SUPER_ADMIN")[] },
    status: { not: "DELETED" as const },
    deletedAt: null,
  };

  const [
    activeHomeownersCount,
    newHomeownersInRangeCount,
    approvedProvidersCount,
    pendingKycCount,
    completedServicesInRangeCount,
    commissionAgg,
    monthlyTransactions,
    verificationQueue,
    lowRatedReviewsCount,
    flaggedAccountsCount,
  ] = await Promise.all([
    prisma.user.count({
      where: {
        role: "HOMEOWNER",
        status: "ACTIVE",
        deletedAt: null,
      },
    }),
    prisma.user.count({
      where: {
        role: "HOMEOWNER",
        status: "ACTIVE",
        deletedAt: null,
        ...(cutoffDate ? { createdAt: { gte: cutoffDate } } : {}),
      },
    }),
    prisma.provider.count({
      where: {
        verificationStatus: "APPROVED",
        user: nonAdminProviderUserFilter,
      },
    }),
    prisma.provider.count({
      where: {
        verificationStatus: "PENDING_VERIFICATION",
        user: nonAdminProviderUserFilter,
      },
    }),
    prisma.serviceOrder.count({
      where: {
        status: "COMPLETED",
        ...(cutoffDate ? { updatedAt: { gte: cutoffDate } } : {}),
      },
    }),
    prisma.paymentTransaction.aggregate({
      where: {
        status: "SUCCESS",
        ...(cutoffDate ? { transactionDate: { gte: cutoffDate } } : {}),
      },
      _sum: {
        platformComission: true,
        totalAmount: true,
      },
    }),
    prisma.paymentTransaction.findMany({
      where: {
        status: "SUCCESS",
        transactionDate: { gte: sevenMonthsAgo },
      },
      select: {
        transactionDate: true,
        totalAmount: true,
        platformComission: true,
      },
    }),
    prisma.provider.findMany({
      where: {
        verificationStatus: "PENDING_VERIFICATION",
        user: nonAdminProviderUserFilter,
      },
      orderBy: { updatedAt: "asc" },
      take: 2,
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            avatarUrl: true,
          },
        },
        offeredServices: {
          take: 1,
          include: {
            category: { select: { name: true } },
          },
        },
      },
    }),
    prisma.review.count({
      where: {
        isDeleted: false,
        starRating: { lte: 2 },
      },
    }),
    prisma.user.count({
      where: {
        status: { in: ["SUSPENDED", "BANNED"] },
      },
    }),
  ]);

  const platformCommissionTotal = Number(
    commissionAgg._sum.platformComission ?? 0
  );

  const homeownerGrowthPct =
    activeHomeownersCount > 0
      ? Math.round((newHomeownersInRangeCount / activeHomeownersCount) * 100)
      : 0;

  const monthlySeries = buildLastSevenMonthsSeries(monthlyTransactions);
  const maxBarValue = Math.max(
    ...monthlySeries.flatMap((m) => [m.income, m.commissions]),
    1
  );
  const hasAnyChartData = monthlySeries.some(
    (m) => m.income > 0 || m.commissions > 0
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
        Global metrics overview
      </h1>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col items-center justify-center rounded-2xl bg-white px-5 py-5 text-center shadow-xs">
          <p className="text-xs font-bold text-tx-black">Active Homeowners</p>
          <p className="mt-1.5 text-2xl font-extrabold text-tx-navy">
            {formatInt(activeHomeownersCount)}
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-600">
            +{homeownerGrowthPct}% {getRangeSubtitle(activeRange)}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl bg-white px-5 py-5 text-center shadow-xs">
          <p className="text-xs font-bold text-tx-black">Approved Providers</p>
          <p className="mt-1.5 text-2xl font-extrabold text-tx-navy">
            {formatInt(approvedProvidersCount)}
          </p>
          <Link
            href="/admin/verifications"
            className="mt-1.5 inline-block rounded-full bg-amber-500 px-3 py-0.5 text-[11px] font-bold text-white transition hover:bg-amber-600"
          >
            {pendingKycCount} Pending
          </Link>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl bg-white px-5 py-5 text-center shadow-xs">
          <p className="text-xs font-bold text-tx-black">
            Completed services {getRangeSubtitle(activeRange)}
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-tx-navy">
            {formatInt(completedServicesInRangeCount)}
          </p>
          <p className="mt-1 text-xs font-semibold text-emerald-600">
            100% settled
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl bg-white px-5 py-5 text-center shadow-xs">
          <p className="text-xs font-bold text-tx-black">Platform Commission</p>
          <p className="mt-1.5 text-2xl font-extrabold text-tx-navy">
            {formatWholeCurrency(platformCommissionTotal)}
          </p>
          <p className="mt-1 text-xs font-bold text-tx-black">
            10%–15% take rate
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="flex flex-col justify-between rounded-2xl bg-white p-6 shadow-xs lg:col-span-2">
          <div>
            <h2 className="text-xl font-extrabold text-tx-navy">
              Financial Overview
            </h2>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-bold text-tx-black">
                Gross Revenue
              </span>

              <div className="flex items-center gap-5 text-xs font-bold text-tx-black">
                <span className="flex items-center gap-2">
                  <span className="inline-block h-3 w-2.5 bg-tx-sky" />
                  Income
                </span>
                <span className="flex items-center gap-2">
                  <span className="inline-block h-3 w-2.5 bg-tx-ink" />
                  Commissions
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8">
            <div className="flex h-64 items-end justify-between gap-3 border-b border-tx-gray-light/70 px-2 pt-6 sm:gap-5 sm:px-4">
              {monthlySeries.map((point) => {
                const incomeHeightPct = hasAnyChartData
                  ? Math.max(
                      Math.round((point.income / maxBarValue) * 100),
                      point.income > 0 ? 8 : 2
                    )
                  : 4;

                const commissionHeightPct = hasAnyChartData
                  ? Math.max(
                      Math.round((point.commissions / maxBarValue) * 100),
                      point.commissions > 0 ? 6 : 2
                    )
                  : 2;

                return (
                  <div
                    key={point.monthKey}
                    className="group flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <div className="flex h-full w-full items-end justify-center gap-1.5 sm:gap-2">
                      <div
                        title={`${point.label} Income: ${formatWholeCurrency(point.income)}`}
                        style={{ height: `${incomeHeightPct}%` }}
                        className="w-4 rounded-t-xs bg-tx-sky transition-all duration-300 group-hover:opacity-85 sm:w-6"
                      />
                      <div
                        title={`${point.label} Commissions: ${formatWholeCurrency(point.commissions)}`}
                        style={{ height: `${commissionHeightPct}%` }}
                        className="w-4 rounded-t-xs bg-tx-ink transition-all duration-300 group-hover:opacity-85 sm:w-6"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between px-2 sm:px-4">
              {monthlySeries.map((point) => (
                <span
                  key={point.monthKey}
                  className="flex-1 text-center text-xs font-bold text-tx-black"
                >
                  {point.label}
                </span>
              ))}
            </div>

            {!hasAnyChartData && (
              <p className="mt-3 text-center text-[11px] text-tx-gray-dark">
                No settled transactions recorded in the last 7 months yet.
              </p>
            )}
          </div>
        </section>

        <div className="space-y-6">
          <section className="space-y-4 rounded-2xl bg-white p-5 shadow-xs">
            <h2 className="text-lg font-extrabold text-tx-navy">
              Verification Queue
            </h2>

            {verificationQueue.length === 0 ? (
              <p className="rounded-xl border border-dashed border-tx-gray-light p-4 text-center text-xs text-tx-gray-dark">
                No provider applications pending verification right now.
              </p>
            ) : (
              <div className="space-y-3">
                {verificationQueue.map((prov) => {
                  const shortLastName = prov.user.lastName
                    ? `${prov.user.lastName[0]}.`
                    : "";
                  const categoryLabel =
                    prov.offeredServices[0]?.category.name ?? "Provider";

                  return (
                    <div
                      key={prov.id}
                      className="flex items-center justify-between gap-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {prov.user.avatarUrl ? (
                          <img
                            src={prov.user.avatarUrl}
                            alt={prov.user.firstName}
                            className="h-10 w-10 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tx-navy text-xs font-bold text-white">
                            {getInitials(
                              prov.user.firstName,
                              prov.user.lastName
                            )}
                          </div>
                        )}

                        <p className="truncate text-xs font-bold text-tx-black">
                          {prov.user.firstName} {shortLastName} -{" "}
                          {categoryLabel}
                        </p>
                      </div>

                      <Link
                        href="/admin/verifications"
                        className="shrink-0 rounded-md bg-tx-sky px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-tx-teal"
                      >
                        Verify Docs
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-baseline justify-between pt-1">
              <p className="text-sm font-bold text-tx-black">
                <span className="text-xl font-extrabold text-tx-navy">
                  {pendingKycCount}
                </span>{" "}
                Pending Requests
              </p>
              <Link
                href="/admin/verifications"
                className="text-xs font-semibold text-tx-sky hover:underline"
              >
                View all
              </Link>
            </div>
          </section>

          <section className="space-y-4 rounded-2xl bg-white p-5 shadow-xs">
            <h2 className="text-lg font-extrabold text-tx-navy">
              Recent Reports &amp; Flagged Reviews
            </h2>

            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                    <svg
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-xs font-bold text-tx-black">
                      Inappropriate reviews
                    </p>
                    <p className="text-[11px] text-tx-gray-dark">
                      {lowRatedReviewsCount} low-rated reviews to audit
                    </p>
                  </div>
                </div>

                <Link
                  href="/admin/moderation"
                  className="shrink-0 rounded-md bg-tx-navy px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-tx-ink"
                >
                  Review Flag
                </Link>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                    <svg
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-xs font-bold text-tx-black">
                      Flagged Accounts
                    </p>
                    <p className="text-[11px] text-tx-gray-dark">
                      {flaggedAccountsCount} suspended or banned accounts
                    </p>
                  </div>
                </div>

                <Link
                  href="/admin/users?status=SUSPENDED"
                  className="shrink-0 rounded-md bg-tx-navy px-3.5 py-1.5 text-[11px] font-bold text-white transition hover:bg-tx-ink"
                >
                  Inspect
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboardPage(props: AdminDashboardPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-80 rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="h-80 rounded-2xl bg-white lg:col-span-2" />
            <div className="space-y-6">
              <div className="h-44 rounded-2xl bg-white" />
              <div className="h-44 rounded-2xl bg-white" />
            </div>
          </div>
        </div>
      }
    >
      <GlobalMetricsContent searchParams={props.searchParams} />
    </Suspense>
  );
}