"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";

export interface ModerationActionResult {
  success: boolean;
  error?: string;
}

/**
 * Oculta (Soft Delete: `isDeleted = true`) o restaura (`isDeleted = false`) una reseña,
 * recalcula el rating promedio y totalReviews del Provider afectado,
 * y deja un registro inmutable en `AuditLog`.
 */
export async function toggleReviewVisibility(input: {
  reviewId: string;
  hideReview: boolean;
  reason?: string;
}): Promise<ModerationActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const trimmedReason = input.reason?.trim() ?? "";
  if (input.hideReview && trimmedReason.length < 5) {
    return {
      success: false,
      error: "Please provide a clear moderation reason (at least 5 characters).",
    };
  }

  const review = await prisma.review.findUnique({
    where: { id: input.reviewId },
    include: {
      author: {
        include: {
          user: { select: { firstName: true, lastName: true } },
        },
      },
      target: {
        include: {
          user: { select: { firstName: true, lastName: true } },
        },
      },
      order: {
        include: {
          service: { select: { title: true } },
        },
      },
    },
  });

  if (!review) {
    return { success: false, error: "Review not found." };
  }

  if (review.isDeleted === input.hideReview) {
    return {
      success: false,
      error: input.hideReview
        ? "This review is already hidden."
        : "This review is already visible.",
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.review.update({
      where: { id: review.id },
      data: { isDeleted: input.hideReview },
    });

    // Recalculamos el rating y totalReviews del Provider usando solo reseñas visibles
    const visibleAggregate = await tx.review.aggregate({
      where: {
        targetId: review.targetId,
        isDeleted: false,
      },
      _avg: { starRating: true },
      _count: { id: true },
    });

    const nextTotal = visibleAggregate._count.id;
    const nextRating =
      nextTotal > 0 && visibleAggregate._avg.starRating !== null
        ? Number(visibleAggregate._avg.starRating.toFixed(2))
        : 0;

    await tx.provider.update({
      where: { id: review.targetId },
      data: {
        totalReviews: nextTotal,
        rating: nextRating,
      },
    });

    const authorName = `${review.author.user.firstName} ${review.author.user.lastName}`;
    const providerName = `${review.target.user.firstName} ${review.target.user.lastName}`;

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: input.hideReview ? "DELETE_REVIEW" : "RESTORE_REVIEW",
        targetId: review.id,
        details: input.hideReview
          ? `Soft-deleted ${review.starRating}★ review by ${authorName} for ${providerName} ("${review.order.service.title}"). Reason: ${trimmedReason}`
          : `Restored ${review.starRating}★ review by ${authorName} for ${providerName} ("${review.order.service.title}").`,
      },
    });
  });

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/audit-logs");
  revalidatePath("/admin/users");

  return { success: true };
}