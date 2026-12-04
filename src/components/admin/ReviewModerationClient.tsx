"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toggleReviewVisibility } from "@/actions/admin-moderation-audit.actions";

export interface ModeratedReviewItem {
  id: string;
  orderId: string;
  serviceTitle: string;
  categoryName: string;
  authorUserId: string;
  authorName: string;
  authorEmail: string;
  providerUserId: string;
  providerName: string;
  starRating: number;
  comment: string | null;
  isDeleted: boolean;
  feedbackDate: string;
}

interface ReviewModerationClientProps {
  reviews: ModeratedReviewItem[];
}

type VisibilityFilter = "ALL" | "VISIBLE" | "HIDDEN";
type RatingFilter = "ALL" | "LOW" | "HIGH";

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ReviewModerationClient({
  reviews,
}: ReviewModerationClientProps) {
  const [isPending, startTransition] = useTransition();
  const [visibilityFilter, setVisibilityFilter] =
    useState<VisibilityFilter>("ALL");
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("ALL");
  const [search, setSearch] = useState("");

  // Modal de confirmación para Soft Delete de reseña
  const [hideModalReview, setHideModalReview] =
    useState<ModeratedReviewItem | null>(null);
  const [hideReason, setHideReason] = useState("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const totalCount = reviews.length;
  const visibleCount = reviews.filter((r) => !r.isDeleted).length;
  const hiddenCount = reviews.filter((r) => r.isDeleted).length;
  const lowRatingCount = reviews.filter(
    (r) => !r.isDeleted && r.starRating <= 2
  ).length;

  const filteredReviews = reviews.filter((r) => {
    const matchesVisibility =
      visibilityFilter === "ALL"
        ? true
        : visibilityFilter === "VISIBLE"
          ? !r.isDeleted
          : r.isDeleted;

    const matchesRating =
      ratingFilter === "ALL"
        ? true
        : ratingFilter === "LOW"
          ? r.starRating <= 2
          : r.starRating >= 4;

    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      r.authorName.toLowerCase().includes(q) ||
      r.providerName.toLowerCase().includes(q) ||
      r.serviceTitle.toLowerCase().includes(q) ||
      (r.comment ?? "").toLowerCase().includes(q);

    return matchesVisibility && matchesRating && matchesQuery;
  });

  const handleConfirmHide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hideModalReview) return;

    setFeedback(null);
    startTransition(async () => {
      const res = await toggleReviewVisibility({
        reviewId: hideModalReview.id,
        hideReview: true,
        reason: hideReason,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not hide review.",
        });
        return;
      }

      setHideModalReview(null);
      setHideReason("");
      setFeedback({
        type: "success",
        message:
          "Review soft-deleted, provider rating recalculated, and action logged.",
      });
    });
  };

  const handleRestore = (review: ModeratedReviewItem) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleReviewVisibility({
        reviewId: review.id,
        hideReview: false,
      });

      if (!res.success) {
        setFeedback({
          type: "error",
          message: res.error ?? "Could not restore review.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: "Review restored and provider rating updated.",
      });
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-tx-black">
            Review Moderation
          </h1>
          <p className="mt-1 text-sm text-tx-gray-dark">
            Inspect customer feedback, soft-delete abusive or fraudulent
            reviews, and automatically recalculate provider ratings.
          </p>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search author, provider, service, comment..."
          className="w-full rounded-xl border border-tx-gray-light bg-white px-4 py-2 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none sm:w-80"
        />
      </div>

      {/* KPIs de Moderación */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-tx-gray-muted">
            Total Reviews
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-tx-black">
            {totalCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Published
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-700">
            {visibleCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
            Low Rating (1–2★)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {lowRatingCount}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-700">
            Hidden (Soft-Deleted)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-red-700">
            {hiddenCount}
          </p>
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

      {/* Barra de Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-tx-gray-muted">
            Visibility:
          </span>
          {(["ALL", "VISIBLE", "HIDDEN"] as const).map((vis) => (
            <button
              key={vis}
              type="button"
              onClick={() => setVisibilityFilter(vis)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                visibilityFilter === vis
                  ? "bg-tx-navy text-white"
                  : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
              }`}
            >
              {vis}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold text-tx-gray-muted">
            Rating:
          </span>
          {(
            [
              { id: "ALL", label: "All Ratings" },
              { id: "LOW", label: "Critical (1–2★)" },
              { id: "HIGH", label: "Positive (4–5★)" },
            ] as const
          ).map((rf) => (
            <button
              key={rf.id}
              type="button"
              onClick={() => setRatingFilter(rf.id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition cursor-pointer ${
                ratingFilter === rf.id
                  ? "bg-tx-sky text-white"
                  : "bg-tx-canvas text-tx-ink hover:bg-tx-gray-light/50"
              }`}
            >
              {rf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Listado de Reseñas */}
      <div className="space-y-4">
        {filteredReviews.length === 0 ? (
          <div className="rounded-2xl bg-white p-12 text-center text-sm font-semibold text-tx-gray-dark shadow-xs">
            No reviews match the selected filters.
          </div>
        ) : (
          filteredReviews.map((rev) => (
            <article
              key={rev.id}
              className={`rounded-2xl border p-6 shadow-xs transition ${
                rev.isDeleted
                  ? "border-red-200 bg-red-50/40"
                  : rev.starRating <= 2
                    ? "border-amber-200 bg-white"
                    : "border-transparent bg-white"
              }`}
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-base font-extrabold text-amber-500">
                      {"★".repeat(rev.starRating)}
                      {"☆".repeat(Math.max(0, 5 - rev.starRating))}
                    </span>
                    <span className="rounded-full bg-tx-canvas px-2.5 py-0.5 text-[11px] font-bold text-tx-navy">
                      {rev.categoryName} • {rev.serviceTitle}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        rev.isDeleted
                          ? "bg-red-100 text-red-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {rev.isDeleted ? "HIDDEN (SOFT DELETED)" : "PUBLISHED"}
                    </span>
                  </div>

                  <p className="text-xs text-tx-gray-dark">
                    Author:{" "}
                    <Link
                      href={`/admin/users/${rev.authorUserId}`}
                      className="font-bold text-tx-navy hover:underline"
                    >
                      {rev.authorName}
                    </Link>{" "}
                    → Provider:{" "}
                    <Link
                      href={`/admin/users/${rev.providerUserId}`}
                      className="font-bold text-tx-navy hover:underline"
                    >
                      {rev.providerName}
                    </Link>{" "}
                    • {formatDateTime(rev.feedbackDate)}
                  </p>
                </div>

                {/* Botón de Moderación */}
                <div className="shrink-0">
                  {rev.isDeleted ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleRestore(rev)}
                      className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      Restore Review
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => {
                        setHideModalReview(rev);
                        setHideReason("");
                      }}
                      className="rounded-full bg-[#7F1D17] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#661611] disabled:opacity-50 cursor-pointer"
                    >
                      Soft Delete Review
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-tx-canvas/70 p-4 text-sm text-tx-ink">
                {rev.comment ? (
                  <p className="leading-relaxed">&ldquo;{rev.comment}&rdquo;</p>
                ) : (
                  <p className="italic text-tx-gray-muted">
                    (Star rating submitted without written comment)
                  </p>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Modal de Confirmación de Soft Delete de Reseña */}
      {hideModalReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleConfirmHide}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div>
              <h3 className="text-lg font-extrabold text-tx-black">
                Soft Delete Review
              </h3>
              <p className="mt-1 text-xs text-tx-gray-dark">
                You are hiding a{" "}
                <span className="font-bold text-tx-ink">
                  {hideModalReview.starRating}★ review
                </span>{" "}
                written by{" "}
                <span className="font-bold text-tx-ink">
                  {hideModalReview.authorName}
                </span>{" "}
                for{" "}
                <span className="font-bold text-tx-ink">
                  {hideModalReview.providerName}
                </span>
                . The provider&apos;s public rating will be recalculated
                automatically.
              </p>
            </div>

            <div>
              <label
                htmlFor="hideReviewReason"
                className="block text-xs font-bold text-tx-ink"
              >
                Mandatory Moderation Reason
              </label>
              <textarea
                id="hideReviewReason"
                rows={3}
                required
                minLength={5}
                value={hideReason}
                onChange={(e) => setHideReason(e.target.value)}
                placeholder="e.g., Profanity, spam, off-platform solicitation, or verified fake order..."
                className="mt-1.5 w-full rounded-xl border border-tx-gray-light p-3 text-xs text-tx-black placeholder-tx-gray-muted focus:border-tx-sky focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setHideModalReview(null);
                  setHideReason("");
                }}
                className="rounded-xl border border-tx-gray-light px-4 py-2 text-xs font-bold text-tx-ink hover:bg-tx-canvas cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending || hideReason.trim().length < 5}
                className="rounded-xl bg-[#7F1D17] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#661611] disabled:opacity-50 cursor-pointer"
              >
                {isPending ? "Hiding..." : "Confirm Soft Delete"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}