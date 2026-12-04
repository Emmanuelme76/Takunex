import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  ReviewModerationClient,
  type ModeratedReviewItem,
} from "@/components/admin/ReviewModerationClient";

export const instant = false;

async function ModerationContent() {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const rawReviews = await prisma.review.findMany({
    orderBy: { feedbackDate: "desc" },
    include: {
      author: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      },
      target: {
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      order: {
        include: {
          service: {
            include: {
              category: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const serializedReviews: ModeratedReviewItem[] = rawReviews.map((r) => ({
    id: r.id,
    orderId: r.orderId,
    serviceTitle: r.order.service.title,
    categoryName: r.order.service.category.name,
    authorUserId: r.author.user.id,
    authorName: `${r.author.user.firstName} ${r.author.user.lastName}`,
    authorEmail: r.author.user.email,
    providerUserId: r.target.user.id,
    providerName: `${r.target.user.firstName} ${r.target.user.lastName}`,
    starRating: r.starRating,
    comment: r.comment,
    isDeleted: r.isDeleted,
    feedbackDate: r.feedbackDate.toISOString(),
  }));

  return <ReviewModerationClient reviews={serializedReviews} />;
}

export default function AdminModerationPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="h-24 rounded-2xl bg-white" />
            <div className="h-24 rounded-2xl bg-white" />
            <div className="h-24 rounded-2xl bg-white" />
            <div className="h-24 rounded-2xl bg-white" />
          </div>
          <div className="h-72 rounded-2xl bg-white" />
        </div>
      }
    >
      <ModerationContent />
    </Suspense>
  );
}