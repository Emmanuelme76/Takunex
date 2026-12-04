import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  FinanceOverviewClient,
  type CategoryRevenueBreakdown,
  type SerializedTransaction,
} from "@/components/admin/FinanceOverviewClient";

export const instant = false;

interface AdminFinancePageProps {
  searchParams: Promise<{ range?: string }>;
}

function resolveRangeFilter(rangeParam?: string): {
  startDate: Date | undefined;
  rangeLabel: string;
} {
  const now = new Date();
  switch (rangeParam) {
    case "7d":
      return {
        startDate: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        rangeLabel: "Last 7 Days",
      };
    case "6m": {
      const sixMonthsAgo = new Date(now);
      sixMonthsAgo.setMonth(now.getMonth() - 6);
      return {
        startDate: sixMonthsAgo,
        rangeLabel: "Last 6 Months",
      };
    }
    case "all":
      return {
        startDate: undefined,
        rangeLabel: "All Time",
      };
    case "30d":
    default:
      return {
        startDate: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
        rangeLabel: "Last 30 Days",
      };
  }
}

async function FinanceContent({ searchParams }: AdminFinancePageProps) {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const resolvedParams = await searchParams;
  const { startDate, rangeLabel } = resolveRangeFilter(resolvedParams.range);

  const rawTransactions = await prisma.paymentTransaction.findMany({
    where: startDate
      ? {
          transactionDate: {
            gte: startDate,
          },
        }
      : undefined,
    orderBy: { transactionDate: "desc" },
    include: {
      order: {
        include: {
          client: {
            include: {
              user: { select: { firstName: true, lastName: true } },
            },
          },
          provider: {
            include: {
              user: { select: { firstName: true, lastName: true } },
            },
          },
          service: {
            include: {
              category: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  let grossVolumeSuccess = 0;
  let platformRevenueSuccess = 0;
  let providerPayoutsSuccess = 0;
  let pendingVolume = 0;
  let refundedVolume = 0;
  let rateAccumulator = 0;
  let successCount = 0;
  let cardTransactionsCount = 0;
  let cashTransactionsCount = 0;

  const categoryMap = new Map<string, CategoryRevenueBreakdown>();

  const serializedTransactions: SerializedTransaction[] = rawTransactions.map(
    (tx) => {
      const total = Number(tx.totalAmount);
      const rate = Number(tx.commissionRate);
      const fee = Number(tx.platformComission);
      const net = Number(tx.providerNetAmount);
      const categoryName = tx.order.service.category.name;

      if (tx.paymentType === "CARD") cardTransactionsCount += 1;
      if (tx.paymentType === "CASH") cashTransactionsCount += 1;

      if (tx.status === "SUCCESS") {
        grossVolumeSuccess += total;
        platformRevenueSuccess += fee;
        providerPayoutsSuccess += net;
        rateAccumulator += rate;
        successCount += 1;

        const existingCat = categoryMap.get(categoryName) ?? {
          categoryName,
          ordersCount: 0,
          grossVolume: 0,
          platformRevenue: 0,
        };
        existingCat.ordersCount += 1;
        existingCat.grossVolume += total;
        existingCat.platformRevenue += fee;
        categoryMap.set(categoryName, existingCat);
      } else if (tx.status === "PENDING") {
        pendingVolume += total;
      } else if (tx.status === "REFUNDED") {
        refundedVolume += total;
      }

      return {
        id: tx.id,
        orderId: tx.orderId,
        serviceTitle: tx.order.service.title,
        categoryName,
        homeownerName: `${tx.order.client.user.firstName} ${tx.order.client.user.lastName}`,
        providerName: `${tx.order.provider.user.firstName} ${tx.order.provider.user.lastName}`,
        paymentType: tx.paymentType,
        status: tx.status,
        totalAmount: total,
        commissionRate: rate,
        platformComission: fee,
        providerNetAmount: net,
        transactionDate: tx.transactionDate.toISOString(),
      };
    }
  );

  const categoryBreakdown = Array.from(categoryMap.values()).sort(
    (a, b) => b.grossVolume - a.grossVolume
  );

  const averageCommissionRatePct =
    successCount > 0 ? (rateAccumulator / successCount) * 100 : 12;

  return (
    <FinanceOverviewClient
      rangeLabel={rangeLabel}
      metrics={{
        grossVolumeSuccess,
        platformRevenueSuccess,
        providerPayoutsSuccess,
        pendingVolume,
        refundedVolume,
        averageCommissionRatePct,
        totalTransactions: rawTransactions.length,
        cardTransactionsCount,
        cashTransactionsCount,
      }}
      categoryBreakdown={categoryBreakdown}
      transactions={serializedTransactions}
    />
  );
}

export default function AdminFinancePage(props: AdminFinancePageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
            <div className="h-28 rounded-2xl bg-white" />
          </div>
          <div className="h-80 rounded-2xl bg-white" />
        </div>
      }
    >
      <FinanceContent searchParams={props.searchParams} />
    </Suspense>
  );
}   