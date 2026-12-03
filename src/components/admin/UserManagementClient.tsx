"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  updateUserAccountStatus,
  updateUserSystemRole,
} from "@/actions/admin-users.actions";

export interface ManagedUserItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  role: "HOMEOWNER" | "PROVIDER" | "ADMIN" | "SUPER_ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";
  banReason: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
  providerVerificationStatus:
    | "UNSUBMITTED"
    | "PENDING_VERIFICATION"
    | "APPROVED"
    | "DECLINED"
    | null;
  ordersCount: number;
}

interface UserManagementClientProps {
  users: ManagedUserItem[];
  currentAdminId: string;
  currentAdminRole: "ADMIN" | "SUPER_ADMIN";
  initialQuery?: string;
  initialStatusFilter?: string;
}

type RoleFilter = "ALL" | "HOMEOWNER" | "PROVIDER" | "ADMIN" | "SUPER_ADMIN";
type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";

const SUSPENSION_DAY_OPTIONS = [1, 3, 7, 14, 30] as const;

function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));
}

function getLiftPreviewDate(days: number): string {
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(target);
}

function getRoleBadgeClasses(role: ManagedUserItem["role"]): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "bg-purple-100 text-purple-800 border-purple-200";
    case "ADMIN":
      return "bg-tx-navy text-white border-tx-navy";
    case "PROVIDER":
      return "bg-sky-100 text-sky-800 border-sky-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getStatusBadgeClasses(status: ManagedUserItem["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "SUSPENDED":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "BANNED":
      return "bg-red-100 text-red-800 border-red-200";
    case "DELETED":
      return "bg-neutral-200 text-neutral-700 border-neutral-300";
  }
}

export function UserManagementClient({
  users,
  currentAdminId,
  currentAdminRole,
  initialQuery = "",
  initialStatusFilter = "ALL",
}: UserManagementClientProps) {
  const validInitialStatus: StatusFilter = (
    ["ALL", "ACTIVE", "SUSPENDED", "BANNED", "DELETED"] as const
  ).includes(initialStatusFilter as StatusFilter)
    ? (initialStatusFilter as StatusFilter)
    : "ALL";

  const [search, setSearch] = useState(initialQuery);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>(validInitialStatus);
  const [isPending, startTransition] = useTransition();

  // Modal de sanción / soft delete
  const [sanctionModal, setSanctionModal] = useState<{
    user: ManagedUserItem;
    nextStatus: "SUSPENDED" | "BANNED" | "DELETED";
  } | null>(null);
  const [sanctionReason, setSanctionReason] = useState("");
  const [suspensionDays, setSuspensionDays] = useState<number>(7);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === "ALL" ? true : u.role === roleFilter;
    const matchesStatus =
      statusFilter === "ALL" ? true : u.status === statusFilter;

    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phoneNumber ?? "").toLowerCase().includes(q);

    return matchesRole && matchesStatus && matchesQuery;
  });

  const handleReactivate = (user: ManagedUserItem) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateUserAccountStatus({
        targetUserId: user.id,
        nextStatus: "ACTIVE",
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not reactivate account.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `${user.firstName} ${user.lastName} is now ACTIVE.`,
      });
    });
  };

  const handleConfirmSanction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanctionModal) return;

    setFeedback(null);
    startTransition(async () => {
      const isSuspension = sanctionModal.nextStatus === "SUSPENDED";
      const res = await updateUserAccountStatus({
        targetUserId: sanctionModal.user.id,
        nextStatus: sanctionModal.nextStatus,
        reason: sanctionReason,
        ...(isSuspension ? { suspensionDays } : {}),
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Action failed.",
        });
        return;
      }

      const targetName = `${sanctionModal.user.firstName} ${sanctionModal.user.lastName}`;
      const appliedStatus = sanctionModal.nextStatus;
      const liftDateText = isSuspension
        ? ` until ${getLiftPreviewDate(suspensionDays)}`
        : "";

      setSanctionModal(null);
      setSanctionReason("");
      setFeedback({
        type: "success",
        message: `${targetName} updated to ${appliedStatus}${liftDateText} and notified.`,
      });
    });
  };

  const handleRoleChange = (
    user: ManagedUserItem,
    nextRole: "HOMEOWNER" | "PROVIDER" | "ADMIN"
  ) => {
    if (user.role === nextRole) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await updateUserSystemRole({
        targetUserId: user.id,
        nextRole,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not update user role.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Role for ${user.firstName} ${user.lastName} updated to ${nextRole}.`,
      });
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
            User Management
          </h1>
          <p className="mt-1 text-sm text-tx-gray-dark">
            Click any user to view and edit their profile, apply temporary
            suspensions or permanent bans, and manage administrative roles.
          </p>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email or phone..."
          className="w-full rounded-xl border border-tx-gray-light bg-white px-4 py-2 text-sm text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none sm:w-72"
        />
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-4 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Barra de Filtros: Rol y Estado */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-tx-gray-muted">
            Role:
          </span>
          {(
            ["ALL", "HOMEOWNER", "PROVIDER", "ADMIN", "SUPER_ADMIN"] as const
          ).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                roleFilter === r
                  ? "bg-tx-navy text-white"
                  : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
              }`}
            >
              {r === "ALL" ? "All Roles" : r}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-tx-gray-muted">
            Status:
          </span>
          {(["ALL", "ACTIVE", "SUSPENDED", "BANNED", "DELETED"] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                  statusFilter === st
                    ? "bg-tx-sky text-white"
                    : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
                }`}
              >
                {st === "ALL" ? "All" : st}
              </button>
            )
          )}
        </div>
      </div>

      {/* Tabla de Usuarios */}
      <div className="overflow-hidden rounded-2xl bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-tx-canvas bg-tx-canvas/60 text-[11px] font-bold uppercase tracking-wider text-tx-gray-dark">
                <th className="px-5 py-3.5">User</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Verification &amp; Activity</th>
                <th className="px-4 py-3.5">Joined</th>
                <th className="px-5 py-3.5 text-right">Moderation Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-tx-canvas">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-12 text-center text-sm font-semibold text-tx-gray-dark"
                  >
                    No users match the selected search or filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  const canAssignRole =
                    currentAdminRole === "SUPER_ADMIN" &&
                    !isSelf &&
                    u.role !== "SUPER_ADMIN" &&
                    u.status !== "DELETED";

                  return (
                    <tr
                      key={u.id}
                      className="transition hover:bg-tx-canvas/35"
                    >
                      {/* Usuario (clickeable hacia /admin/users/[userId]) */}
                      <td className="px-5 py-4">
                        <Link
                          href={`/admin/users/${u.id}`}
                          className="group flex items-center gap-3"
                        >
                          <img
                            src={u.avatarUrl || "/profile.svg"}
                            alt={u.firstName}
                            className="h-10 w-10 shrink-0 rounded-full border border-tx-gray-light object-cover transition group-hover:ring-2 group-hover:ring-tx-sky"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-tx-black transition group-hover:text-tx-sky group-hover:underline">
                              {u.firstName} {u.lastName}{" "}
                              {isSelf && (
                                <span className="ml-1 rounded bg-tx-sky/15 px-1.5 py-0.5 text-[10px] font-bold text-tx-navy">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="truncate text-xs text-tx-gray-dark">
                              {u.email}
                            </p>
                            {u.phoneNumber && (
                              <p className="text-[11px] text-tx-gray-muted">
                                {u.phoneNumber}
                              </p>
                            )}
                          </div>
                        </Link>
                      </td>

                      {/* Rol (editable solo por SUPER_ADMIN) */}
                      <td className="px-4 py-4">
                        {canAssignRole ? (
                          <select
                            disabled={isPending}
                            value={u.role}
                            onChange={(e) =>
                              handleRoleChange(
                                u,
                                e.target.value as
                                  | "HOMEOWNER"
                                  | "PROVIDER"
                                  | "ADMIN"
                              )
                            }
                            aria-label={`Change role for ${u.firstName}`}
                            className="rounded-lg border border-tx-gray-light bg-white px-2.5 py-1 text-xs font-bold text-tx-navy focus:border-tx-sky focus:outline-none cursor-pointer"
                          >
                            <option value="HOMEOWNER">HOMEOWNER</option>
                            <option value="PROVIDER">PROVIDER</option>
                            <option value="ADMIN">ADMIN</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getRoleBadgeClasses(u.role)}`}
                          >
                            {u.role}
                          </span>
                        )}
                      </td>

                      {/* Estado + motivo/fecha si está sancionado */}
                      <td className="px-4 py-4">
                        <span
                          className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getStatusBadgeClasses(u.status)}`}
                        >
                          {u.status}
                        </span>
                        {u.banReason && u.status !== "ACTIVE" && (
                          <p
                            title={u.banReason}
                            className="mt-1 max-w-[210px] truncate text-[11px] text-red-600"
                          >
                            {u.banReason}
                          </p>
                        )}
                      </td>

                      {/* Verificación y órdenes */}
                      <td className="px-4 py-4 text-[11px] text-tx-gray-dark">
                        <div className="flex flex-wrap gap-1">
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold ${
                              u.emailVerified
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {u.emailVerified ? "Email ✓" : "Email unverified"}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-semibold ${
                              u.phoneVerified
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {u.phoneVerified ? "Phone ✓" : "No phone"}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-tx-ink">
                          {u.ordersCount} orders
                          {u.providerVerificationStatus
                            ? ` • KYC: ${u.providerVerificationStatus}`
                            : ""}
                        </p>
                      </td>

                      {/* Fecha registro */}
                      <td className="px-4 py-4 text-xs text-tx-gray-dark">
                        {formatShortDate(u.createdAt)}
                      </td>

                      {/* Acciones de Moderación */}
                      <td className="px-5 py-4 text-right">
                        {isSelf ||
                        (u.role === "SUPER_ADMIN" &&
                          currentAdminRole !== "SUPER_ADMIN") ? (
                          <span className="text-[11px] font-semibold text-tx-gray-muted">
                            Protected
                          </span>
                        ) : (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {u.status !== "ACTIVE" && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleReactivate(u)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                              >
                                Activate
                              </button>
                            )}

                            {u.status === "ACTIVE" && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  setSanctionModal({
                                    user: u,
                                    nextStatus: "SUSPENDED",
                                  });
                                  setSuspensionDays(7);
                                  setSanctionReason("");
                                }}
                                className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                              >
                                Suspend
                              </button>
                            )}

                            {u.status !== "BANNED" &&
                              u.status !== "DELETED" && (
                                <button
                                  type="button"
                                  disabled={isPending}
                                  onClick={() => {
                                    setSanctionModal({
                                      user: u,
                                      nextStatus: "BANNED",
                                    });
                                    setSanctionReason("");
                                  }}
                                  className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                                >
                                  Ban
                                </button>
                              )}

                            {u.status !== "DELETED" && (
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => {
                                  setSanctionModal({
                                    user: u,
                                    nextStatus: "DELETED",
                                  });
                                  setSanctionReason("");
                                }}
                                className="rounded-lg border border-tx-gray-light bg-white px-2.5 py-1 text-[11px] font-bold text-tx-gray-dark transition hover:bg-neutral-100 disabled:opacity-50 cursor-pointer"
                              >
                                Soft Delete
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Confirmación de Sanción / Soft Delete */}
      {sanctionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleConfirmSanction}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="text-lg font-extrabold text-tx-black">
                {sanctionModal.nextStatus === "SUSPENDED"
                  ? "Suspend User Account"
                  : sanctionModal.nextStatus === "BANNED"
                    ? "Ban User Account"
                    : "Soft Delete User Account"}
              </h3>
              <p className="mt-1 text-xs text-tx-gray-dark">
                Target:{" "}
                <span className="font-bold text-tx-ink">
                  {sanctionModal.user.firstName} {sanctionModal.user.lastName}
                </span>{" "}
                ({sanctionModal.user.email}). This action will block access and
                record an immutable audit log entry.
              </p>
            </div>

            {/* Selector de duración (solo para SUSPENDED) */}
            {sanctionModal.nextStatus === "SUSPENDED" && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <label className="block text-xs font-bold text-tx-ink">
                  Suspension Duration (Days)
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {SUSPENSION_DAY_OPTIONS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setSuspensionDays(days)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        suspensionDays === days
                          ? "bg-amber-600 text-white shadow-2xs"
                          : "bg-white text-tx-ink hover:bg-amber-100"
                      }`}
                    >
                      {days} {days === 1 ? "day" : "days"}
                    </button>
                  ))}
                </div>

                <p className="pt-1 text-[11px] font-medium text-amber-900">
                  User notification will state suspension lifts on:{" "}
                  <span className="font-extrabold">
                    {getLiftPreviewDate(suspensionDays)}
                  </span>
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="sanctionReasonInput"
                className="block text-xs font-bold text-tx-ink"
              >
                Mandatory Reason
              </label>
              <textarea
                id="sanctionReasonInput"
                rows={3}
                required
                minLength={5}
                value={sanctionReason}
                onChange={(e) => setSanctionReason(e.target.value)}
                placeholder="Enter policy violation details or administrative reason..."
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light p-3 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSanctionModal(null);
                  setSanctionReason("");
                }}
                className="rounded-xl border border-tx-gray-light px-4 py-2 text-xs font-bold text-tx-ink hover:bg-tx-canvas cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || sanctionReason.trim().length < 5}
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white transition disabled:opacity-50 cursor-pointer ${
                  sanctionModal.nextStatus === "SUSPENDED"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {isPending
                  ? "Applying..."
                  : sanctionModal.nextStatus === "SUSPENDED"
                    ? `Suspend for ${suspensionDays}d`
                    : `Confirm ${sanctionModal.nextStatus}`}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}