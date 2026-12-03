"use client";

import { useState } from "react";

export interface SerializedTransaction {
  id: string;
  orderId: string;
  serviceTitle: string;
  categoryName: string;
  homeownerName: string;
  providerName: string;
  paymentType: "CARD" | "CASH";
  status: "PENDING" | "SUCCESS" | "FAILED" | "REFUNDED";
  totalAmount: number;
  commissionRate: number;
  platformComission: number;
  providerNetAmount: number;
  transactionDate: string;
}

export interface CategoryRevenueBreakdown {
  categoryName: string;
  ordersCount: number;
  grossVolume: number;
  platformRevenue: number;
}

interface FinanceOverviewClientProps {
  rangeLabel: string;
  metrics: {
    grossVolumeSuccess: number;
    platformRevenueSuccess: number;
    providerPayoutsSuccess: number;
    pendingVolume: number;
    refundedVolume: number;
    averageCommissionRatePct: number;
    totalTransactions: number;
    cardTransactionsCount: number;
    cashTransactionsCount: number;
  };
  categoryBreakdown: CategoryRevenueBreakdown[];
  transactions: SerializedTransaction[];
}

type StatusFilter = "ALL" | "SUCCESS" | "PENDING" | "FAILED" | "REFUNDED";
type MethodFilter = "ALL" | "CARD" | "CASH";

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function getPaymentStatusBadge(status: SerializedTransaction["status"]): string {
  switch (status) {
    case "SUCCESS":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "PENDING":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "REFUNDED":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "FAILED":
      return "bg-red-100 text-red-800 border-red-200";
  }
}

export function FinanceOverviewClient({
  rangeLabel,
  metrics,
  categoryBreakdown,
  transactions,
}: FinanceOverviewClientProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [methodFilter, setMethodFilter] = useState<MethodFilter>("ALL");
  const [search, setSearch] = useState("");

  const filteredTransactions = transactions.filter((t) => {
    const matchesStatus =
      statusFilter === "ALL" ? true : t.status === statusFilter;
    const matchesMethod =
      methodFilter === "ALL" ? true : t.paymentType === methodFilter;

    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      t.serviceTitle.toLowerCase().includes(q) ||
      t.categoryName.toLowerCase().includes(q) ||
      t.homeownerName.toLowerCase().includes(q) ||
      t.providerName.toLowerCase().includes(q) ||
      t.id.toLowerCase().includes(q);

    return matchesStatus && matchesMethod && matchesQuery;
  });

  const handleExportCsv = () => {
    const headers = [
      "Transaction ID",
      "Date",
      "Service",
      "Category",
      "Homeowner",
      "Provider",
      "Method",
      "Status",
      "Gross Amount (USD)",
      "Commission Rate (%)",
      "Takunex Fee (USD)",
      "Provider Net (USD)",
    ];

    const rows = filteredTransactions.map((t) => [
      t.id,
      t.transactionDate,
      `"${t.serviceTitle.replaceAll('"', '""')}"`,
      `"${t.categoryName.replaceAll('"', '""')}"`,
      `"${t.homeownerName.replaceAll('"', '""')}"`,
      `"${t.providerName.replaceAll('"', '""')}"`,
      t.paymentType,
      t.status,
      t.totalAmount.toFixed(2),
      (t.commissionRate * 100).toFixed(1),
      t.platformComission.toFixed(2),
      t.providerNetAmount.toFixed(2),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `takunex-finance-report-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
              Financial Metrics &amp; Ledger
            </h1>
            <span className="rounded-full bg-tx-navy/10 px-3 py-1 text-xs font-bold text-tx-navy">
              {rangeLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-tx-gray-dark">
            Monitor gross transaction volume, Takunex platform commissions
            (10%–15%), provider net payouts, and payment settlements.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredTransactions.length === 0}
          className="self-start rounded-full bg-tx-navy px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-tx-ink disabled:opacity-45 cursor-pointer sm:self-auto"
        >
          Export CSV ({filteredTransactions.length})
        </button>
      </div>

      {/* KPIs Financieros */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl bg-white p-5 shadow-xs">
          <p className="text-xs font-bold uppercase tracking-wider text-tx-gray-muted">
            Gross Volume (Settled)
          </p>
          <p className="mt-2 text-2xl font-extrabold text-tx-black">
            {formatCurrency(metrics.grossVolumeSuccess)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-tx-gray-dark">
            Pending escrow: {formatCurrency(metrics.pendingVolume)}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-tx-sky/30 bg-white p-5 shadow-xs">
          <p className="text-xs font-bold uppercase tracking-wider text-tx-sky">
            Takunex Net Revenue
          </p>
          <p className="mt-2 text-2xl font-extrabold text-tx-navy">
            {formatCurrency(metrics.platformRevenueSuccess)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-tx-gray-dark">
            Avg. fee rate: {metrics.averageCommissionRatePct.toFixed(1)}%
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs">
          <p className="text-xs font-bold uppercase tracking-wider text-tx-gray-muted">
            Provider Net Payouts
          </p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700">
            {formatCurrency(metrics.providerPayoutsSuccess)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-tx-gray-dark">
            Refunded: {formatCurrency(metrics.refundedVolume)}
          </p>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-xs">
          <p className="text-xs font-bold uppercase tracking-wider text-tx-gray-muted">
            Payment Split
          </p>
          <p className="mt-2 text-2xl font-extrabold text-tx-black">
            {metrics.totalTransactions} transactions
          </p>
          <p className="mt-1 text-[11px] font-medium text-tx-gray-dark">
            Card: {metrics.cardTransactionsCount} • Cash:{" "}
            {metrics.cashTransactionsCount}
          </p>
        </div>
      </div>

      {/* Desglose de Ingresos por Categoría */}
      {categoryBreakdown.length > 0 && (
        <section className="rounded-2xl bg-white p-6 shadow-xs">
          <h2 className="text-base font-extrabold text-tx-navy">
            Revenue by Service Category (Settled)
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categoryBreakdown.map((cat) => (
              <div
                key={cat.categoryName}
                className="rounded-xl border border-tx-gray-light bg-tx-canvas/45 p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-tx-black">
                    {cat.categoryName}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-tx-navy">
                    {cat.ordersCount} paid
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between text-xs">
                  <span className="text-tx-gray-dark">
                    Gross:{" "}
                    <strong className="text-tx-black">
                      {formatCurrency(cat.grossVolume)}
                    </strong>
                  </span>
                  <span className="font-bold text-tx-sky">
                    Fee: {formatCurrency(cat.platformRevenue)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filtros del Libro Mayor */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-tx-gray-muted">
            Status:
          </span>
          {(["ALL", "SUCCESS", "PENDING", "REFUNDED", "FAILED"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-tx-navy text-white"
                    : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {(["ALL", "CARD", "CASH"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethodFilter(m)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  methodFilter === m
                    ? "bg-tx-sky text-white"
                    : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search service, client, provider..."
            className="rounded-xl border border-tx-gray-light bg-white px-3.5 py-1.5 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
          />
        </div>
      </div>

      {/* Tabla de Transacciones */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-tx-canvas bg-tx-canvas/60 text-[11px] font-bold uppercase tracking-wider text-tx-gray-dark">
                <th className="px-5 py-3.5">Date &amp; Service</th>
                <th className="px-4 py-3.5">Parties</th>
                <th className="px-4 py-3.5">Method</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Gross</th>
                <th className="px-4 py-3.5 text-right">Takunex Fee</th>
                <th className="px-5 py-3.5 text-right">Provider Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tx-canvas">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-6 py-12 text-center text-sm font-semibold text-tx-gray-dark"
                  >
                    No payment transactions match the selected date range or
                    filters.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((t) => (
                  <tr key={t.id} className="transition hover:bg-tx-canvas/35">
                    <td className="px-5 py-4">
                      <p className="font-bold text-tx-black">
                        {t.serviceTitle}
                      </p>
                      <p className="text-[11px] text-tx-gray-dark">
                        {t.categoryName} • {formatDateTime(t.transactionDate)}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-semibold text-tx-ink">
                        Client: {t.homeownerName}
                      </p>
                      <p className="text-[11px] text-tx-gray-dark">
                        Pro: {t.providerName}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded bg-tx-canvas px-2 py-0.5 text-[11px] font-bold text-tx-navy">
                        {t.paymentType}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getPaymentStatusBadge(t.status)}`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right font-bold text-tx-black">
                      {formatCurrency(t.totalAmount)}
                    </td>
                    <td className="px-4 py-4 text-right font-bold text-tx-sky">
                      {formatCurrency(t.platformComission)}{" "}
                      <span className="text-[10px] font-normal text-tx-gray-muted">
                        ({(t.commissionRate * 100).toFixed(0)}%)
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right font-bold text-emerald-700">
                      {formatCurrency(t.providerNetAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}