"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  updateUserAccountStatus,
  updateUserAvatarByAdmin,
  updateUserProfileDetails,
  updateUserSystemRole,
} from "@/actions/admin-users.actions";

export interface UserReviewPreview {
  id: string;
  starRating: number;
  comment: string | null;
  createdAt: string;
  counterpartyName: string;
  serviceTitle: string;
}

export interface UserProfileDetail {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string | null;
  avatarUrl: string | null;
  role: "HOMEOWNER" | "PROVIDER" | "ADMIN" | "SUPER_ADMIN";
  status: "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";
  banReason: string | null;
  hasHomeownerProfile: boolean;
  hasProviderProfile: boolean;
  createdAt: string;
  submittedReviews: UserReviewPreview[];
  receivedReviews: UserReviewPreview[];
}

interface UserProfileClientProps {
  profile: UserProfileDetail;
  currentAdminId: string;
  currentAdminRole: "ADMIN" | "SUPER_ADMIN";
}

const SUSPENSION_DAY_OPTIONS = [1, 3, 7, 14, 30] as const;

function getLiftPreviewDate(days: number): string {
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(target);
}

function getProfileSubtitle(p: UserProfileDetail): string {
  const tags: string[] = [];
  if (p.hasHomeownerProfile) tags.push("Homeowner");
  if (p.hasProviderProfile) tags.push("Provider");
  if (p.role === "ADMIN") tags.push("Admin");
  if (p.role === "SUPER_ADMIN") tags.push("Super Admin");
  return tags.length > 0 ? tags.join(" – ") : p.role;
}

function getStatusPillInfo(status: UserProfileDetail["status"]) {
  switch (status) {
    case "ACTIVE":
      return {
        label: "Status: Active",
        classes: "bg-[#65A33A] text-white",
      };
    case "SUSPENDED":
      return {
        label: "Status: Suspended",
        classes: "bg-amber-500 text-white",
      };
    case "BANNED":
      return {
        label: "Status: Banned",
        classes: "bg-[#7F1D17] text-white",
      };
    case "DELETED":
      return {
        label: "Status: Deleted",
        classes: "bg-neutral-600 text-white",
      };
  }
}

export function UserProfileClient({
  profile,
  currentAdminId,
  currentAdminRole,
}: UserProfileClientProps) {
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Estado de avatar
  const [currentAvatar, setCurrentAvatar] = useState<string | null>(
    profile.avatarUrl
  );

  // Estado editable de Profile Data
  const [editingField, setEditingField] = useState<
    "name" | "email" | "phone" | null
  >(null);
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [email, setEmail] = useState(profile.email);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber ?? "");

  // Modal de confirmación antes de guardar cambios en Profile Data
  const [confirmSaveModalOpen, setConfirmSaveModalOpen] = useState(false);

  const hasUnsavedChanges =
    firstName.trim() !== profile.firstName ||
    lastName.trim() !== profile.lastName ||
    email.trim().toLowerCase() !== profile.email.toLowerCase() ||
    phoneNumber.trim() !== (profile.phoneNumber ?? "");

  // Acordeón Admin Tools
  const [adminToolsOpen, setAdminToolsOpen] = useState(true);

  // Modal de Sanción / Soft Delete
  const [sanctionModal, setSanctionModal] = useState<
    "SUSPENDED" | "BANNED" | "DELETED" | null
  >(null);
  const [sanctionReason, setSanctionReason] = useState("");
  const [suspensionDays, setSuspensionDays] = useState<number>(7);

  // Modal de Reseñas
  const [reviewsModalType, setReviewsModalType] = useState<
    "submitted" | "received" | null
  >(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const isSelf = profile.id === currentAdminId;
  const isProtected =
    isSelf ||
    (profile.role === "SUPER_ADMIN" && currentAdminRole !== "SUPER_ADMIN");
  const canEditAvatar =
    !(profile.role === "SUPER_ADMIN" && currentAdminRole !== "SUPER_ADMIN" && !isSelf);
  const canAssignRole =
    currentAdminRole === "SUPER_ADMIN" &&
    !isSelf &&
    profile.role !== "SUPER_ADMIN" &&
    profile.status !== "DELETED";

  const statusPill = getStatusPillInfo(profile.status);

  const handleAvatarFileSelected = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFeedback(null);
    const fd = new FormData();
    fd.append("targetUserId", profile.id);
    fd.append("avatarFile", file);

    startTransition(async () => {
      const res = await updateUserAvatarByAdmin(fd);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not upload profile photo.",
        });
        return;
      }

      setCurrentAvatar(res.avatarUrl ?? null);
      setFeedback({
        type: "success",
        message: "Profile photo updated and recorded in AuditLog.",
      });
    });
  };

  const handleRemoveAvatar = () => {
    setFeedback(null);
    const fd = new FormData();
    fd.append("targetUserId", profile.id);
    fd.append("removeAvatar", "true");

    startTransition(async () => {
      const res = await updateUserAvatarByAdmin(fd);
      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not remove profile photo.",
        });
        return;
      }

      setCurrentAvatar(null);
      setFeedback({
        type: "success",
        message: "Profile photo removed.",
      });
    });
  };

  const handleDiscardEdits = () => {
    setFirstName(profile.firstName);
    setLastName(profile.lastName);
    setEmail(profile.email);
    setPhoneNumber(profile.phoneNumber ?? "");
    setEditingField(null);
    setConfirmSaveModalOpen(false);
  };

  const handleOpenSaveConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasUnsavedChanges) {
      setEditingField(null);
      return;
    }
    setConfirmSaveModalOpen(true);
  };

  const handleConfirmSaveProfile = () => {
    setFeedback(null);

    startTransition(async () => {
      const res = await updateUserProfileDetails({
        targetUserId: profile.id,
        firstName,
        lastName,
        email,
        phoneNumber,
      });

      if (!res.success) {
        setConfirmSaveModalOpen(false);
        setFeedback({
          type: "error",
          message: res.error ?? "Could not update profile.",
        });
        return;
      }

      setConfirmSaveModalOpen(false);
      setEditingField(null);
      setFeedback({
        type: "success",
        message: "Profile data updated and recorded in AuditLog.",
      });
    });
  };

  const handleUnbanOrActivate = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateUserAccountStatus({
        targetUserId: profile.id,
        nextStatus: "ACTIVE",
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to activate account.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: "User account is now Active.",
      });
    });
  };

  const handleConfirmSanction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanctionModal) return;

    setFeedback(null);
    startTransition(async () => {
      const isSuspension = sanctionModal === "SUSPENDED";
      const res = await updateUserAccountStatus({
        targetUserId: profile.id,
        nextStatus: sanctionModal,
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

      const applied = sanctionModal;
      setSanctionModal(null);
      setSanctionReason("");
      setFeedback({
        type: "success",
        message: `Account status updated to ${applied}.`,
      });
    });
  };

  const handleRoleChange = (nextRole: "HOMEOWNER" | "PROVIDER" | "ADMIN") => {
    if (nextRole === profile.role) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await updateUserSystemRole({
        targetUserId: profile.id,
        nextRole,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not change role.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `System role updated to ${nextRole}.`,
      });
    });
  };

  const activeReviewsList =
    reviewsModalType === "submitted"
      ? profile.submittedReviews
      : profile.receivedReviews;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Navegación superior */}
      <div>
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-tx-navy hover:underline"
        >
          ← Back to User Management
        </Link>
      </div>

      {/* Título + Píldora Status: Active */}
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
          User Profile
        </h1>
        <span
          className={`rounded-full px-4 py-1 text-xs font-bold shadow-2xs ${statusPill.classes}`}
        >
          {statusPill.label}
        </span>
      </div>

      {/* Feedback Banner */}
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

      {/* Grid Principal (2/3 izquierda, 1/3 derecha) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Columna Izquierda */}
        <div className="space-y-6 lg:col-span-2">
          {/* Tarjeta Superior: Avatar circular editable + Nombre + Subtítulo de roles */}
          <section className="flex flex-col items-center gap-6 rounded-2xl bg-white p-6 shadow-xs sm:flex-row">
            <div className="flex shrink-0 flex-col items-center gap-2">
              <div className="relative">
                <img
                  src={currentAvatar || "/profile.svg"}
                  alt={`${profile.firstName} ${profile.lastName}`}
                  className="h-28 w-28 rounded-full border border-tx-gray-light object-cover"
                />
                {canEditAvatar && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => fileInputRef.current?.click()}
                    title="Change profile photo"
                    aria-label="Change profile photo"
                    className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-tx-navy text-white shadow-xs transition hover:bg-tx-sky disabled:opacity-50 cursor-pointer"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z"
                      />
                    </svg>
                  </button>
                )}
              </div>

              {canEditAvatar && (
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleAvatarFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => fileInputRef.current?.click()}
                    className="text-tx-navy hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {isPending ? "Updating..." : "Change photo"}
                  </button>
                  {currentAvatar && (
                    <>
                      <span className="text-tx-gray-muted">•</span>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={handleRemoveAvatar}
                        className="text-red-600 hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="text-center sm:text-left">
              <h2 className="text-3xl font-extrabold tracking-tight text-tx-black">
                {profile.firstName} {profile.lastName}
              </h2>
              <p className="mt-1 text-base font-bold text-tx-navy">
                {getProfileSubtitle(profile)}
              </p>
              {profile.banReason && profile.status !== "ACTIVE" && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                  <span className="font-bold">Restriction note:</span>{" "}
                  {profile.banReason}
                </p>
              )}
            </div>
          </section>

          {/* Tarjeta Profile Data con resaltado claro al editar y botón Save Changes */}
          <form
            onSubmit={handleOpenSaveConfirmation}
            className="space-y-4 rounded-2xl bg-white p-6 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-tx-navy">
                Profile Data
              </h3>
              {(editingField !== null || hasUnsavedChanges) && (
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-tx-sky">
                  Edit Mode Active
                </span>
              )}
            </div>

            {/* Campo 1: Name */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-tx-navy">
                  Name
                </label>
                {editingField === "name" && (
                  <span className="text-[11px] font-bold text-tx-sky">
                    Editing Name
                  </span>
                )}
              </div>
              {editingField === "name" ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    autoFocus
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="rounded-xl border-2 border-tx-sky bg-white px-4 py-2.5 text-sm font-semibold text-tx-black ring-2 ring-tx-sky/20 focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="rounded-xl border-2 border-tx-sky bg-white px-4 py-2.5 text-sm font-semibold text-tx-black ring-2 ring-tx-sky/20 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-transparent bg-[#E8E9EB] px-4 py-2.5 transition hover:border-tx-gray-light">
                  <span className="text-sm font-medium text-tx-black">
                    {firstName} {lastName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingField("name")}
                    aria-label="Edit name"
                    className="rounded-lg p-1 text-tx-gray-dark transition hover:bg-white hover:text-tx-navy cursor-pointer"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Campo 2: Email */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-tx-navy">
                  Email
                </label>
                {editingField === "email" && (
                  <span className="text-[11px] font-bold text-tx-sky">
                    Editing Email
                  </span>
                )}
              </div>
              {editingField === "email" ? (
                <div className="flex items-center justify-between rounded-xl border-2 border-tx-sky bg-white px-4 py-2.5 ring-2 ring-tx-sky/20">
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-transparent text-sm font-semibold text-tx-black focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-transparent bg-[#E8E9EB] px-4 py-2.5 transition hover:border-tx-gray-light">
                  <span className="text-sm font-medium text-tx-black">
                    {email}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingField("email")}
                    aria-label="Edit email"
                    className="ml-2 rounded-lg p-1 text-tx-gray-dark transition hover:bg-white hover:text-tx-navy cursor-pointer"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Campo 3: Phone Number */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-tx-navy">
                  Phone Number
                </label>
                {editingField === "phone" && (
                  <span className="text-[11px] font-bold text-tx-sky">
                    Editing Phone Number
                  </span>
                )}
              </div>
              {editingField === "phone" ? (
                <div className="flex items-center justify-between rounded-xl border-2 border-tx-sky bg-white px-4 py-2.5 ring-2 ring-tx-sky/20">
                  <input
                    type="text"
                    autoFocus
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+523312345678"
                    className="w-full bg-transparent text-sm font-semibold text-tx-black focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-transparent bg-[#E8E9EB] px-4 py-2.5 transition hover:border-tx-gray-light">
                  <span className="text-sm font-medium text-tx-black">
                    {phoneNumber || "No phone registered"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingField("phone")}
                    aria-label="Edit phone number"
                    className="ml-2 rounded-lg p-1 text-tx-gray-dark transition hover:bg-white hover:text-tx-navy cursor-pointer"
                  >
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L6.832 19.82a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897L16.863 4.487zm0 0L19.5 7.125"
                      />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {/* Barra de acciones: Cancelar / Guardar cambios */}
            {(editingField !== null || hasUnsavedChanges) && (
              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-tx-canvas pt-4">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleDiscardEdits}
                  className="rounded-full border border-tx-gray-light bg-white px-5 py-2 text-xs font-bold text-tx-ink transition hover:bg-tx-canvas disabled:opacity-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || !hasUnsavedChanges}
                  className="rounded-full bg-tx-navy px-6 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-tx-ink disabled:opacity-45 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            )}
          </form>
        </div>

        {/* Columna Derecha */}
        <div className="space-y-6">
          {/* Tarjeta Superior: Admin Tools */}
          <section className="rounded-2xl bg-white p-6 shadow-xs">
            <button
              type="button"
              onClick={() => setAdminToolsOpen((prev) => !prev)}
              className="flex w-full items-center justify-between text-left cursor-pointer"
            >
              <h3 className="text-xl font-extrabold text-tx-navy">
                Admin Tools
              </h3>
              <span className="text-sm font-bold text-tx-black">
                {adminToolsOpen ? "⌄" : "›"}
              </span>
            </button>

            {adminToolsOpen && (
              <div className="mt-5 space-y-3">
                {isProtected ? (
                  <p className="rounded-xl bg-tx-canvas p-3 text-center text-xs font-semibold text-tx-gray-dark">
                    Protected administrative account.
                  </p>
                ) : (
                  <>
                    {/* Ban */}
                    {profile.status !== "BANNED" &&
                      profile.status !== "DELETED" && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setSanctionModal("BANNED");
                            setSanctionReason("");
                          }}
                          className="w-full rounded-xl bg-[#7F1D17] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#661611] disabled:opacity-50 cursor-pointer"
                        >
                          Ban
                        </button>
                      )}

                    {/* Suspend (temporal con días) */}
                    {profile.status === "ACTIVE" && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setSanctionModal("SUSPENDED");
                          setSuspensionDays(7);
                          setSanctionReason("");
                        }}
                        className="w-full rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                      >
                        Suspend
                      </button>
                    )}

                    {/* Unban / Activate */}
                    <button
                      type="button"
                      disabled={isPending || profile.status === "ACTIVE"}
                      onClick={handleUnbanOrActivate}
                      className="w-full rounded-xl bg-[#1D70B8] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#175b96] disabled:opacity-45 cursor-pointer"
                    >
                      Unban
                    </button>

                    {/* Delete Account (Soft Delete) */}
                    {profile.status !== "DELETED" && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          setSanctionModal("DELETED");
                          setSanctionReason("");
                        }}
                        className="w-full rounded-xl border border-[#7F1D17] bg-white px-4 py-3 text-sm font-bold text-[#7F1D17] transition hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                      >
                        Delete Account
                      </button>
                    )}
                  </>
                )}

                {/* Selector de Rol exclusivo SUPER_ADMIN */}
                {canAssignRole && (
                  <div className="border-t border-tx-canvas pt-2">
                    <label
                      htmlFor="profileRoleSelect"
                      className="block text-[11px] font-bold uppercase tracking-wide text-tx-gray-muted"
                    >
                      System Role (Super Admin)
                    </label>
                    <select
                      id="profileRoleSelect"
                      disabled={isPending}
                      value={profile.role}
                      onChange={(e) =>
                        handleRoleChange(
                          e.target.value as "HOMEOWNER" | "PROVIDER" | "ADMIN"
                        )
                      }
                      className="mt-1.5 w-full rounded-xl border border-tx-gray-light bg-tx-canvas/50 px-3 py-2 text-xs font-bold text-tx-navy focus:border-tx-sky focus:outline-none cursor-pointer"
                    >
                      <option value="HOMEOWNER">HOMEOWNER</option>
                      <option value="PROVIDER">PROVIDER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Tarjeta Inferior: View Submitted Reviews & View Received Reviews */}
          <section className="space-y-4 rounded-2xl bg-white p-6 shadow-xs">
            <button
              type="button"
              onClick={() => setReviewsModalType("submitted")}
              className="flex w-full items-center justify-between text-left text-sm font-semibold text-tx-black transition hover:text-tx-navy cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <svg
                  className="h-5 w-5 text-tx-black"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
                  />
                </svg>
                View Submitted Reviews
              </span>
              <span className="rounded-full bg-tx-canvas px-2 py-0.5 text-xs font-bold text-tx-navy">
                {profile.submittedReviews.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setReviewsModalType("received")}
              className="flex w-full items-center justify-between text-left text-sm font-semibold text-tx-black transition hover:text-tx-navy cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <svg
                  className="h-5 w-5 text-tx-black"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.8}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
                  />
                </svg>
                View Received Reviews
              </span>
              <span className="rounded-full bg-tx-canvas px-2 py-0.5 text-xs font-bold text-tx-navy">
                {profile.receivedReviews.length}
              </span>
            </button>
          </section>
        </div>
      </div>

      {/* Modal de Confirmación de Guardado en Profile Data */}
      {confirmSaveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div>
              <h3 className="text-lg font-extrabold text-tx-navy">
                Confirm Profile Changes
              </h3>
              <p className="mt-1 text-xs text-tx-gray-dark">
                Please verify the updates below before saving. This action will
                update the user&apos;s account record and create an audit log
                entry.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-tx-gray-light bg-tx-canvas/60 p-3.5 text-xs">
              {(firstName.trim() !== profile.firstName ||
                lastName.trim() !== profile.lastName) && (
                <div>
                  <span className="font-bold text-tx-gray-muted">Name: </span>
                  <span className="line-through text-tx-gray-dark">
                    {profile.firstName} {profile.lastName}
                  </span>{" "}
                  →{" "}
                  <span className="font-bold text-tx-black">
                    {firstName.trim()} {lastName.trim()}
                  </span>
                </div>
              )}

              {email.trim().toLowerCase() !== profile.email.toLowerCase() && (
                <div>
                  <span className="font-bold text-tx-gray-muted">Email: </span>
                  <span className="line-through text-tx-gray-dark">
                    {profile.email}
                  </span>{" "}
                  →{" "}
                  <span className="font-bold text-tx-black">
                    {email.trim().toLowerCase()}
                  </span>
                </div>
              )}

              {phoneNumber.trim() !== (profile.phoneNumber ?? "") && (
                <div>
                  <span className="font-bold text-tx-gray-muted">Phone: </span>
                  <span className="line-through text-tx-gray-dark">
                    {profile.phoneNumber || "(empty)"}
                  </span>{" "}
                  →{" "}
                  <span className="font-bold text-tx-black">
                    {phoneNumber.trim() || "(empty)"}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setConfirmSaveModalOpen(false)}
                className="rounded-xl border border-tx-gray-light px-4 py-2 text-xs font-bold text-tx-ink hover:bg-tx-canvas cursor-pointer"
              >
                Review Again
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmSaveProfile}
                className="rounded-xl bg-tx-navy px-5 py-2 text-xs font-bold text-white transition hover:bg-tx-ink disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Saving..." : "Confirm & Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 1: Sanción / Soft Delete */}
      {sanctionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleConfirmSanction}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="text-lg font-extrabold text-tx-black">
                {sanctionModal === "SUSPENDED"
                  ? "Suspend User Account"
                  : sanctionModal === "BANNED"
                    ? "Ban User Account"
                    : "Delete User Account (Soft Delete)"}
              </h3>
              <p className="mt-1 text-xs text-tx-gray-dark">
                Target:{" "}
                <span className="font-bold text-tx-ink">
                  {profile.firstName} {profile.lastName}
                </span>
                . This restriction will redirect the user to the restricted
                account notice and log the decision.
              </p>
            </div>

            {sanctionModal === "SUSPENDED" && (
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
                          ? "bg-amber-600 text-white"
                          : "bg-white text-tx-ink hover:bg-amber-100"
                      }`}
                    >
                      {days} {days === 1 ? "day" : "days"}
                    </button>
                  ))}
                </div>
                <p className="pt-1 text-[11px] font-medium text-amber-900">
                  Lifts on:{" "}
                  <span className="font-extrabold">
                    {getLiftPreviewDate(suspensionDays)}
                  </span>
                </p>
              </div>
            )}

            <div>
              <label
                htmlFor="profileSanctionReason"
                className="block text-xs font-bold text-tx-ink"
              >
                Mandatory Reason
              </label>
              <textarea
                id="profileSanctionReason"
                rows={3}
                required
                minLength={5}
                value={sanctionReason}
                onChange={(e) => setSanctionReason(e.target.value)}
                placeholder="Write the reason for this action..."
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
                className="rounded-xl bg-[#7F1D17] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#661611] disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Applying..." : `Confirm ${sanctionModal}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Submitted / Received Reviews */}
      {reviewsModalType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-tx-gray-light px-6 py-4">
              <h3 className="text-base font-extrabold text-tx-navy">
                {reviewsModalType === "submitted"
                  ? `Reviews Submitted by ${profile.firstName}`
                  : `Reviews Received by ${profile.firstName}`}
              </h3>
              <button
                type="button"
                onClick={() => setReviewsModalType(null)}
                className="rounded-lg bg-tx-ink px-3 py-1.5 text-xs font-bold text-white hover:bg-tx-navy cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {activeReviewsList.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-tx-gray-dark">
                  No reviews found in this section.
                </p>
              ) : (
                activeReviewsList.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-tx-gray-light bg-tx-canvas/40 p-4"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-tx-black">
                        {rev.serviceTitle} •{" "}
                        <span className="font-normal text-tx-gray-dark">
                          with {rev.counterpartyName}
                        </span>
                      </span>
                      <span className="font-extrabold text-amber-500">
                        {"★".repeat(rev.starRating)}
                        {"☆".repeat(Math.max(0, 5 - rev.starRating))}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-tx-ink">
                      {rev.comment || "(No written comment)"}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}