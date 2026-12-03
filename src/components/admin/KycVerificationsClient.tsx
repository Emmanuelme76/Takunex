"use client";

import { useState, useTransition } from "react";
import {
  getProviderDocumentSignedUrl,
  reviewProviderKycApplication,
} from "@/actions/admin-kyc.actions";

export interface ProviderKycDocumentItem {
  id: string;
  type: "GOVERNMENT_ID" | "PROOF_OF_ADDRESS";
  storagePath: string;
  uploadedAt: string;
}

export interface ProviderKycApplicationItem {
  id: string;
  aboutMe: string | null;
  payoutAccountInfo: string | null;
  locationLabel: string;
  verificationStatus:
    | "UNSUBMITTED"
    | "PENDING_VERIFICATION"
    | "APPROVED"
    | "DECLINED";
  rejectionReason: string | null;
  updatedAt: string;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string | null;
    avatarUrl: string | null;
    createdAt: string;
  };
  categoryIds: string[];
  documents: ProviderKycDocumentItem[];
}

export interface ServiceCategoryOption {
  id: string;
  name: string;
}

interface KycVerificationsClientProps {
  applications: ProviderKycApplicationItem[];
  allCategories: ServiceCategoryOption[];
}

type StatusFilter =
  | "PENDING_VERIFICATION"
  | "APPROVED"
  | "DECLINED"
  | "ALL";

interface ParsedPayoutInfo {
  bankName?: string;
  cardholderName?: string;
  accountLast4?: string;
  clabeLast4?: string;
  rawFallback?: string;
}

function getStatusLabel(
  status: ProviderKycApplicationItem["verificationStatus"]
): string {
  switch (status) {
    case "PENDING_VERIFICATION":
      return "Pending Review";
    case "APPROVED":
      return "Approved";
    case "DECLINED":
      return "Declined";
    default:
      return "Unsubmitted";
  }
}

function parsePayoutAccountInfo(raw: string | null): ParsedPayoutInfo | null {
  if (!raw || !raw.trim()) return null;

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed === "object" && parsed !== null) {
      return {
        bankName:
          typeof parsed.bankName === "string" ? parsed.bankName : undefined,
        cardholderName:
          typeof parsed.cardholderName === "string"
            ? parsed.cardholderName
            : undefined,
        accountLast4:
          typeof parsed.accountLast4 === "string"
            ? parsed.accountLast4
            : undefined,
        clabeLast4:
          typeof parsed.clabeLast4 === "string"
            ? parsed.clabeLast4
            : undefined,
      };
    }
  } catch {
    // Fallback a texto plano si no es JSON
  }

  return { rawFallback: raw.trim() };
}

export function KycVerificationsClient({
  applications,
  allCategories,
}: KycVerificationsClientProps) {
  const [filter, setFilter] = useState<StatusFilter>("PENDING_VERIFICATION");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [previewDoc, setPreviewDoc] = useState<{
    providerName: string;
    documentType: string;
    signedUrl: string;
  } | null>(null);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);

  const [showPaymentInfo, setShowPaymentInfo] = useState(false);

  const [rejectTarget, setRejectTarget] =
    useState<ProviderKycApplicationItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const visibleQueue = applications.filter((app) =>
    filter === "ALL" ? true : app.verificationStatus === filter
  );

  const activeApp =
    visibleQueue.find((a) => a.id === selectedId) ?? visibleQueue[0] ?? null;

  const activeIndex = activeApp
    ? visibleQueue.findIndex((a) => a.id === activeApp.id)
    : -1;

  const handleSelectPrev = () => {
    if (visibleQueue.length <= 1 || activeIndex < 0) return;
    const prevIdx =
      (activeIndex - 1 + visibleQueue.length) % visibleQueue.length;
    setSelectedId(visibleQueue[prevIdx].id);
    setShowPaymentInfo(false);
    setFeedback(null);
  };

  const handleSelectNext = () => {
    if (visibleQueue.length <= 1 || activeIndex < 0) return;
    const nextIdx = (activeIndex + 1) % visibleQueue.length;
    setSelectedId(visibleQueue[nextIdx].id);
    setShowPaymentInfo(false);
    setFeedback(null);
  };

  const handleOpenDocument = async (
    app: ProviderKycApplicationItem,
    doc: ProviderKycDocumentItem | undefined,
    label: string
  ) => {
    setFeedback(null);
    if (!doc) {
      setFeedback({
        type: "error",
        message: `${app.user.firstName} has not uploaded ${label} yet.`,
      });
      return;
    }

    setLoadingDocId(doc.id);
    const res = await getProviderDocumentSignedUrl(doc.id);
    setLoadingDocId(null);

    if (!res.success || !res.signedUrl) {
      setFeedback({
        type: "error",
        message: res.error ?? "Unable to sign document URL.",
      });
      return;
    }

    setPreviewDoc({
      providerName: `${app.user.firstName} ${app.user.lastName}`,
      documentType: label,
      signedUrl: res.signedUrl,
    });
  };

  const handleApprove = (app: ProviderKycApplicationItem) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await reviewProviderKycApplication({
        providerId: app.id,
        decision: "APPROVED",
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to approve provider.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `${app.user.firstName} ${app.user.lastName} has been approved.`,
      });
    });
  };

  const handleConfirmReject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await reviewProviderKycApplication({
        providerId: rejectTarget.id,
        decision: "DECLINED",
        rejectionReason,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Failed to decline provider.",
        });
        return;
      }

      const name = `${rejectTarget.user.firstName} ${rejectTarget.user.lastName}`;
      setRejectTarget(null);
      setRejectionReason("");
      setFeedback({
        type: "success",
        message: `Application for ${name} was declined and recorded.`,
      });
    });
  };

  const govIdDoc = activeApp?.documents.find(
    (d) => d.type === "GOVERNMENT_ID"
  );
  const addressDoc = activeApp?.documents.find(
    (d) => d.type === "PROOF_OF_ADDRESS"
  );
  const parsedPayout = parsePayoutAccountInfo(
    activeApp?.payoutAccountInfo ?? null
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado + Selector de cola */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
          Audit Providers
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "PENDING_VERIFICATION", label: "Pending" },
              { key: "APPROVED", label: "Approved" },
              { key: "DECLINED", label: "Declined" },
              { key: "ALL", label: "All" },
            ] as const
          ).map((tab) => {
            const count =
              tab.key === "ALL"
                ? applications.length
                : applications.filter((a) => a.verificationStatus === tab.key)
                    .length;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setFilter(tab.key);
                  setSelectedId(null);
                  setShowPaymentInfo(false);
                  setFeedback(null);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  filter === tab.key
                    ? "bg-tx-navy text-white"
                    : "bg-white text-tx-ink hover:bg-tx-gray-light/40"
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}

          {visibleQueue.length > 1 && (
            <div className="ml-2 flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 shadow-xs">
              <button
                type="button"
                onClick={handleSelectPrev}
                aria-label="Previous provider"
                className="rounded-full px-2 py-0.5 text-xs font-bold text-tx-navy hover:bg-tx-canvas cursor-pointer"
              >
                ←
              </button>
              <span className="text-xs font-bold text-tx-ink">
                {activeIndex + 1} / {visibleQueue.length}
              </span>
              <button
                type="button"
                onClick={handleSelectNext}
                aria-label="Next provider"
                className="rounded-full px-2 py-0.5 text-xs font-bold text-tx-navy hover:bg-tx-canvas cursor-pointer"
              >
                →
              </button>
            </div>
          )}
        </div>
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

      {!activeApp ? (
        <div className="rounded-2xl border border-dashed border-tx-gray-light bg-white p-12 text-center">
          <p className="text-sm font-bold text-tx-ink">
            {filter === "ALL"
              ? "No provider applications registered yet."
              : `No providers in "${getStatusLabel(filter)}" right now.`}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Columna Izquierda (2/3): Tarjeta de Perfil + Tarjeta de Documentos/Acciones */}
          <div className="space-y-6 lg:col-span-2">
            {/* Tarjeta Superior: Avatar circular + Nombre del proveedor */}
            <section className="flex flex-col items-center gap-5 rounded-2xl bg-white p-6 shadow-xs sm:flex-row">
              <img
                src={activeApp.user.avatarUrl || "/profile.svg"}
                alt={`${activeApp.user.firstName} ${activeApp.user.lastName}`}
                className="h-24 w-24 shrink-0 rounded-full border border-tx-gray-light object-cover"
              />
              <div className="text-center sm:text-left">
                <h2 className="text-3xl font-extrabold tracking-tight text-tx-black">
                  {activeApp.user.firstName} {activeApp.user.lastName}
                </h2>
                <p className="mt-1 text-xs text-tx-gray-dark">
                  {activeApp.user.email}
                  {activeApp.user.phoneNumber
                    ? ` • ${activeApp.user.phoneNumber}`
                    : ""}
                </p>
                {activeApp.verificationStatus === "DECLINED" &&
                  activeApp.rejectionReason && (
                    <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                      <span className="font-bold">Declined reason:</span>{" "}
                      {activeApp.rejectionReason}
                    </p>
                  )}
              </div>
            </section>

            {/* Tarjeta Inferior: 4 Píldoras a la izquierda + Botones Approved / Declined a la derecha */}
            <section className="rounded-2xl bg-white p-6 shadow-xs">
              <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
                {/* 4 filas de información/documentos */}
                <div className="w-full max-w-xs space-y-3.5">
                  {/* 1. View ID card */}
                  <button
                    type="button"
                    disabled={loadingDocId === govIdDoc?.id}
                    onClick={() =>
                      handleOpenDocument(activeApp, govIdDoc, "ID Card")
                    }
                    className="flex w-full items-center justify-between rounded-2xl bg-[#E8E9EB] px-5 py-3.5 text-left text-sm font-bold text-tx-navy transition hover:bg-[#dfe1e4] disabled:opacity-60 cursor-pointer"
                  >
                    <span>
                      {loadingDocId === govIdDoc?.id
                        ? "Signing ID card..."
                        : "View ID card"}
                    </span>
                    {!govIdDoc && (
                      <span className="text-[10px] font-semibold text-amber-700">
                        Missing
                      </span>
                    )}
                  </button>

                  {/* 2. View Proof of address */}
                  <button
                    type="button"
                    disabled={loadingDocId === addressDoc?.id}
                    onClick={() =>
                      handleOpenDocument(
                        activeApp,
                        addressDoc,
                        "Proof of Address"
                      )
                    }
                    className="flex w-full items-center justify-between rounded-2xl bg-[#E8E9EB] px-5 py-3.5 text-left text-sm font-bold text-tx-navy transition hover:bg-[#dfe1e4] disabled:opacity-60 cursor-pointer"
                  >
                    <span>
                      {loadingDocId === addressDoc?.id
                        ? "Signing proof..."
                        : "View Proof of address"}
                    </span>
                    {!addressDoc && (
                      <span className="text-[10px] font-semibold text-amber-700">
                        Missing
                      </span>
                    )}
                  </button>

                  {/* 3. Location */}
                  <div className="rounded-2xl bg-[#E8E9EB] px-5 py-3">
                    <p className="text-sm font-bold text-tx-navy">Location</p>
                    <p className="text-[11px] font-medium text-tx-black">
                      {activeApp.locationLabel}
                    </p>
                  </div>

                  {/* 4. Payment Service (Tarjeta bancaria estructurada) */}
                  <div className="w-full rounded-2xl bg-[#E8E9EB] px-5 py-3.5 transition">
                    <button
                      type="button"
                      onClick={() => setShowPaymentInfo((prev) => !prev)}
                      className="flex w-full items-center justify-between text-left cursor-pointer"
                    >
                      <div>
                        <p className="text-sm font-bold text-tx-navy">
                          Payment Service
                        </p>
                        {!showPaymentInfo && (
                          <p className="text-[11px] font-medium text-tx-gray-dark">
                            {parsedPayout?.bankName
                              ? `${parsedPayout.bankName} • Click to inspect`
                              : parsedPayout
                                ? "Click to inspect payout details"
                                : "No payout account configured"}
                          </p>
                        )}
                      </div>

                      <span className="text-xs font-bold text-tx-navy">
                        {showPaymentInfo ? "▲" : "▼"}
                      </span>
                    </button>

                    {showPaymentInfo && (
                      <div className="mt-3 rounded-xl bg-white p-3.5 shadow-2xs">
                        {!parsedPayout ? (
                          <p className="text-xs text-tx-gray-dark">
                            No payout account configured yet.
                          </p>
                        ) : parsedPayout.rawFallback ? (
                          <p className="text-xs font-medium text-tx-black">
                            {parsedPayout.rawFallback}
                          </p>
                        ) : (
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 border-b border-tx-canvas pb-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wide text-tx-gray-muted">
                                Bank
                              </span>
                              <span className="rounded-md bg-tx-navy px-2.5 py-0.5 text-xs font-bold text-white">
                                {parsedPayout.bankName || "N/A"}
                              </span>
                            </div>

                            {parsedPayout.cardholderName && (
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-wide text-tx-gray-muted">
                                  Account Holder
                                </p>
                                <p className="text-xs font-bold text-tx-black">
                                  {parsedPayout.cardholderName}
                                </p>
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-2 pt-0.5">
                              {parsedPayout.accountLast4 && (
                                <div className="rounded-lg bg-tx-canvas/70 px-2.5 py-1.5">
                                  <p className="text-[10px] font-semibold text-tx-gray-muted">
                                    Account
                                  </p>
                                  <p className="font-mono text-xs font-bold text-tx-ink">
                                    •••• {parsedPayout.accountLast4}
                                  </p>
                                </div>
                              )}

                              {parsedPayout.clabeLast4 && (
                                <div className="rounded-lg bg-tx-canvas/70 px-2.5 py-1.5">
                                  <p className="text-[10px] font-semibold text-tx-gray-muted">
                                    CLABE
                                  </p>
                                  <p className="font-mono text-xs font-bold text-tx-ink">
                                    •••• {parsedPayout.clabeLast4}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Botones Approved / Declined abajo a la derecha */}
                <div className="flex flex-col gap-3 sm:w-44">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleApprove(activeApp)}
                    className="w-full rounded-full bg-[#5C9E31] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#4e8829] disabled:opacity-50 cursor-pointer"
                  >
                    {isPending ? "Saving..." : "Approved"}
                  </button>

                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => {
                      setRejectTarget(activeApp);
                      setRejectionReason(activeApp.rejectionReason ?? "");
                    }}
                    className="w-full rounded-full bg-[#801E17] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#691711] disabled:opacity-50 cursor-pointer"
                  >
                    Declined
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Columna Derecha (1/3): Píldora de Estado + Tarjeta View Services */}
          <div className="space-y-6">
            {/* Estado superior derecho (Pending Review) */}
            <div className="flex h-14 items-center justify-center rounded-2xl bg-white px-6 shadow-xs">
              <span className="text-base font-medium text-tx-navy">
                {getStatusLabel(activeApp.verificationStatus)}
              </span>
            </div>

            {/* Tarjeta View Services con checkboxes */}
            <section className="rounded-2xl bg-white p-6 shadow-xs">
              <h3 className="text-lg font-extrabold text-tx-navy">
                View Services
              </h3>

              {allCategories.length === 0 ? (
                <p className="mt-4 text-xs text-tx-gray-dark">
                  No service categories configured yet.
                </p>
              ) : (
                <ul className="mt-5 space-y-3.5">
                  {allCategories.map((cat) => {
                    const isChecked = activeApp.categoryIds.includes(cat.id);
                    return (
                      <li key={cat.id} className="flex items-center gap-3">
                        <span
                          aria-checked={isChecked}
                          role="checkbox"
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-xs transition ${
                            isChecked
                              ? "bg-[#1D70B8] text-white"
                              : "bg-[#D9D9D9]"
                          }`}
                        >
                          {isChecked && (
                            <svg
                              className="h-3 w-3"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={3}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          )}
                        </span>
                        <span className="text-sm font-medium text-tx-black">
                          {cat.name}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Modal 1: Visor de Documento Firmado */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-tx-gray-light px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-tx-navy">
                  {previewDoc.documentType}
                </h3>
                <p className="text-xs text-tx-gray-dark">
                  Applicant: {previewDoc.providerName} • Temporary signed URL
                  (valid 15 min)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-tx-gray-light px-3 py-1.5 text-xs font-bold text-tx-navy hover:bg-tx-canvas"
                >
                  Open in new tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-lg bg-tx-ink px-3 py-1.5 text-xs font-bold text-white hover:bg-tx-navy cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-tx-canvas p-4">
              {previewDoc.signedUrl.toLowerCase().includes(".pdf") ? (
                <iframe
                  src={previewDoc.signedUrl}
                  title={previewDoc.documentType}
                  className="h-[70vh] w-full rounded-xl border border-tx-gray-light bg-white"
                />
              ) : (
                <img
                  src={previewDoc.signedUrl}
                  alt={previewDoc.documentType}
                  className="mx-auto max-h-[70vh] rounded-xl object-contain shadow-xs"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Confirmación de Rechazo con Motivo Obligatorio */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="text-lg font-extrabold text-tx-black">
                Decline Provider Application
              </h3>
              <p className="mt-1 text-xs text-tx-gray-dark">
                You are declining{" "}
                <span className="font-bold text-tx-ink">
                  {rejectTarget.user.firstName} {rejectTarget.user.lastName}
                </span>
                . The reason will be sent to the provider and recorded in the
                audit log.
              </p>
            </div>

            <div>
              <label
                htmlFor="rejectionReasonInput"
                className="block text-xs font-bold text-tx-ink"
              >
                Rejection Reason (required)
              </label>
              <textarea
                id="rejectionReasonInput"
                rows={4}
                required
                minLength={5}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g., Government ID image is blurry or expired; proof of address does not match full name."
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light p-3 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectionReason("");
                }}
                className="rounded-xl border border-tx-gray-light px-4 py-2 text-xs font-bold text-tx-ink hover:bg-tx-canvas cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || rejectionReason.trim().length < 5}
                className="rounded-xl bg-[#801E17] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#691711] disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Declining..." : "Confirm Decline"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}