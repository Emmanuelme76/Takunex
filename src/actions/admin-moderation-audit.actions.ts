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
 * deja un registro inmutable en `AuditLog` y notifica al autor en `Notification`.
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
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      target: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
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
    const serviceTitle = review.order.service.title;

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: input.hideReview ? "DELETE_REVIEW" : "RESTORE_REVIEW",
        targetId: review.id,
        details: input.hideReview
          ? `Soft-deleted ${review.starRating}★ review by ${authorName} for ${providerName} ("${serviceTitle}"). Reason: ${trimmedReason}`
          : `Restored ${review.starRating}★ review by ${authorName} for ${providerName} ("${serviceTitle}").`,
      },
    });

    // Envía notificación al Homeowner (autor de la reseña) con el motivo
    await tx.notification.create({
      data: {
        userId: review.author.user.id,
        title: input.hideReview
          ? "Review Removed by Moderation"
          : "Review Restored",
        message: input.hideReview
          ? `Your ${review.starRating}-star review for "${serviceTitle}" (${providerName}) was removed by Takunex moderation. Reason: ${trimmedReason}`
          : `Your ${review.starRating}-star review for "${serviceTitle}" (${providerName}) has been restored and is visible again.`,
        metadata: {
          type: input.hideReview ? "REVIEW_MODERATED" : "REVIEW_RESTORED",
          reviewId: review.id,
          orderId: review.orderId,
          reason: input.hideReview ? trimmedReason : null,
        },
      },
    });

    // Notifica también al Provider cuya calificación fue recalculada
    await tx.notification.create({
      data: {
        userId: review.target.user.id,
        title: input.hideReview
          ? "A Review on Your Profile Was Removed"
          : "A Review on Your Profile Was Restored",
        message: input.hideReview
          ? `A ${review.starRating}-star review for "${serviceTitle}" was removed by Takunex moderation. Your overall rating has been updated to ${nextRating.toFixed(1)}★.`
          : `A ${review.starRating}-star review for "${serviceTitle}" was restored. Your overall rating has been updated to ${nextRating.toFixed(1)}★.`,
        metadata: {
          type: input.hideReview ? "PROVIDER_REVIEW_REMOVED" : "PROVIDER_REVIEW_RESTORED",
          reviewId: review.id,
          orderId: review.orderId,
        },
      },
    });
  });

  revalidatePath("/admin/moderation");
  revalidatePath("/admin/audit-logs");
  revalidatePath("/admin/users");
  revalidatePath("/homeowner/notifications");
  revalidatePath("/provider/notifications");

  return { success: true };
}