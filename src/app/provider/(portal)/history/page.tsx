import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { requireProvider } from "@/lib/provider/session";
import { getProviderHistory } from "@/lib/provider/account-queries";
import { money } from "@/lib/provider/format";
import { StatusBadge } from "@/components/provider/portal/StatusBadge";
import { StarIcon } from "@/components/provider/portal/icons";

async function HistoryContent() {
  await connection();
  const { provider } = await requireProvider();
  const { items, completedCount, totalNet, totalCommission } =
    await getProviderHistory(provider.id);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-4xl font-bold text-tx-navy">History</h1>
        <p className="mt-1 text-sm text-tx-gray-dark">
          Your completed and cancelled orders, with earnings and platform commission.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Completed Orders
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{completedCount}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Net Earnings
          </p>
          <p className="mt-1 text-2xl font-extrabold text-tx-navy">{money(totalNet)}</p>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-tx-gray-muted">
            Commission Paid
          </p>
          <p className="mt-1 text-2xl font-extrabold text-tx-teal">{money(totalCommission)}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-tx-ink">No history yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-tx-gray-dark">
            Once your orders are completed or cancelled, they will appear here.
          </p>
          <Link
            href="/provider/orders"
            className="mt-5 inline-block rounded-lg bg-tx-sky px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-tx-teal"
          >
            Go to orders
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((o) => (
            <li key={o.id}>
              <Link
                href={`/provider/orders/${o.id}`}
                className="block rounded-2xl bg-white p-5 shadow-sm transition hover:ring-2 hover:ring-tx-sky"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg font-bold text-tx-ink">{o.serviceTitle}</h2>
                      <StatusBadge status={o.status} />
                    </div>
                    <p className="text-sm text-tx-gray-dark">
                      Client: <span className="font-semibold text-tx-ink">{o.clientName}</span>{" "}
                      • {o.dateLabel}
                    </p>
                  </div>

                  {o.net !== null && o.total !== null && (
                    <div className="text-right">
                      <p className="text-lg font-bold text-tx-navy">+{money(o.net)}</p>
                      <p className="text-xs text-tx-gray-dark">
                        {money(o.total)} total • {o.paymentType === "CASH" ? "Cash" : "Card"}
                      </p>
                      <p className="text-xs text-tx-gray-dark">
                        Commission {o.commissionPct}% (−{money(o.commission ?? 0)})
                      </p>
                    </div>
                  )}
                </div>

                {o.status === "COMPLETED" && o.stars !== null && (
                  <div className="mt-4 flex items-center gap-2 border-t border-tx-canvas pt-3 text-xs text-tx-gray-dark">
                    <span
                      className="flex text-tx-star"
                      role="img"
                      aria-label={`${o.stars} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((n) => (
                        <StarIcon key={n} className="h-4 w-4" filled={n <= o.stars!} />
                      ))}
                    </span>
                    Client rating
                  </div>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ProviderHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl animate-pulse space-y-4">
          <div className="h-8 w-56 rounded-lg bg-tx-gray-light" />
          <div className="h-40 rounded-2xl bg-white" />
        </div>
      }
    >
      <HistoryContent />
    </Suspense>
  );
}
