"use client";

import { useState } from "react";
import Link from "next/link";

export interface AdminDirectoryItem {
  userId: string;
  administratorId: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  role: "ADMIN" | "SUPER_ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";
  actionsCount: number;
}

export interface SerializedAuditLogItem {
  id: string;
  action: string;
  targetId: string;
  details: string | null;
  createdAt: string;
  adminName: string;
  adminEmail: string;
  adminRole: "ADMIN" | "SUPER_ADMIN";
}

interface AuditLogsClientProps {
  admins: AdminDirectoryItem[];
  logs: SerializedAuditLogItem[];
  currentAdminRole: "ADMIN" | "SUPER_ADMIN";
}

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

function getActionBadgeStyle(action: string): string {
  if (action.includes("BAN") || action.includes("DELETE") || action.includes("DECLINE")) {
    return "bg-red-100 text-red-800 border-red-200";
  }
  if (action.includes("SUSPEND") || action.includes("DISABLE")) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (
    action.includes("APPROVE") ||
    action.includes("REACTIVATE") ||
    action.includes("RESTORE") ||
    action.includes("ENABLE") ||
    action.includes("CREATE")
  ) {
    return "bg-emerald-100 text-emerald-800 border-emerald-200";
  }
  return "bg-sky-100 text-sky-800 border-sky-200";
}

export function AuditLogsClient({
  admins,
  logs,
  currentAdminRole,
}: AuditLogsClientProps) {
  const [actionFilter, setActionFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action))).sort();

  const filteredLogs = logs.filter((log) => {
    const matchesAction =
      actionFilter === "ALL" ? true : log.action === actionFilter;

    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      log.action.toLowerCase().includes(q) ||
      log.adminName.toLowerCase().includes(q) ||
      log.targetId.toLowerCase().includes(q) ||
      (log.details ?? "").toLowerCase().includes(q);

    return matchesAction && matchesQuery;
  });

  const handleExportLogsCsv = () => {
    const headers = [
      "Audit Log ID",
      "Timestamp",
      "Admin Name",
      "Admin Role",
      "Action",
      "Target ID",
      "Details",
    ];

    const rows = filteredLogs.map((l) => [
      l.id,
      l.createdAt,
      `"${l.adminName.replaceAll('"', '""')}"`,
      l.adminRole,
      l.action,
      l.targetId,
      `"${(l.details ?? "").replaceAll('"', '""')}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `takunex-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`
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
          <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
            Admin Roles &amp; Security Audit Logs
          </h1>
          <p className="mt-1 text-sm text-tx-gray-dark">
            Review active administrative personnel and inspect the immutable
            record of every privileged action performed on Takunex.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {currentAdminRole === "SUPER_ADMIN" && (
            <Link
              href="/admin/users"
              className="rounded-full border border-tx-navy bg-white px-4 py-2 text-xs font-bold text-tx-navy transition hover:bg-tx-canvas"
            >
              Manage Roles in Users →
            </Link>
          )}
          <button
            type="button"
            onClick={handleExportLogsCsv}
            disabled={filteredLogs.length === 0}
            className="rounded-full bg-tx-navy px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-tx-ink disabled:opacity-45 cursor-pointer"
          >
            Export Audit CSV ({filteredLogs.length})
          </button>
        </div>
      </div>

      {/* Directorio de Administradores Activos */}
      <section className="rounded-2xl bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-tx-navy">
            Administrative Staff Directory ({admins.length})
          </h2>
          <span className="text-xs font-semibold text-tx-gray-muted">
            {currentAdminRole === "SUPER_ADMIN"
              ? "You have SUPER_ADMIN role assignment privileges"
              : "Read-only role directory"}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {admins.map((adm) => (
            <Link
              key={adm.userId}
              href={`/admin/users/${adm.userId}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-tx-gray-light bg-tx-canvas/45 p-4 transition hover:border-tx-sky hover:bg-white"
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={adm.avatarUrl || "/profile.svg"}
                  alt={adm.firstName}
                  className="h-10 w-10 shrink-0 rounded-full border border-tx-gray-light object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-tx-black">
                    {adm.firstName} {adm.lastName}
                  </p>
                  <p className="truncate text-[11px] text-tx-gray-dark">
                    {adm.email}
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    adm.role === "SUPER_ADMIN"
                      ? "bg-purple-100 text-purple-800"
                      : "bg-tx-navy text-white"
                  }`}
                >
                  {adm.role}
                </span>
                <p className="mt-1 text-[11px] font-semibold text-tx-gray-muted">
                  {adm.actionsCount} logged
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Filtros de AuditLog */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2">
          <label
            htmlFor="auditActionFilter"
            className="text-xs font-bold text-tx-gray-muted"
          >
            Action Type:
          </label>
          <select
            id="auditActionFilter"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-xl border border-tx-gray-light bg-white px-3 py-1.5 text-xs font-bold text-tx-navy focus:border-tx-sky focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Actions ({logs.length})</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search admin, target ID, or details..."
          className="w-full rounded-xl border border-tx-gray-light bg-white px-3.5 py-1.5 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none sm:w-80"
        />
      </div>

      {/* Tabla Inmutable de Audit Logs */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-tx-canvas bg-tx-canvas/60 text-[11px] font-bold uppercase tracking-wider text-tx-gray-dark">
                <th className="px-5 py-3.5">Timestamp</th>
                <th className="px-4 py-3.5">Administrator</th>
                <th className="px-4 py-3.5">Action</th>
                <th className="px-4 py-3.5">Target ID</th>
                <th className="px-5 py-3.5">Details &amp; Justification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tx-canvas">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-12 text-center text-sm font-semibold text-tx-gray-dark"
                  >
                    No audit log entries match the current filter.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="transition hover:bg-tx-canvas/35">
                    <td className="whitespace-nowrap px-5 py-4 text-[11px] font-medium text-tx-gray-dark">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-bold text-tx-black">{log.adminName}</p>
                      <p className="text-[11px] text-tx-gray-muted">
                        {log.adminRole}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getActionBadgeStyle(log.action)}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-mono text-[11px] text-tx-gray-dark">
                      {log.targetId.slice(0, 8)}…
                    </td>
                    <td className="max-w-md px-5 py-4 text-xs text-tx-ink">
                      {log.details || "—"}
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