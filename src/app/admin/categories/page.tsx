import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";
import {
  CategoryCatalogClient,
  type CategoryCatalogItem,
} from "@/components/admin/CategoryCatalogClient";

export const instant = false;

async function CategoriesContent() {
  await connection();

  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    redirect("/login");
  }

  const rawCategories = await prisma.serviceCategory.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      _count: {
        select: { services: true },
      },
    },
  });

  const serializedCategories: CategoryCatalogItem[] = rawCategories.map(
    (cat) => ({
      id: cat.id,
      name: cat.name,
      description: cat.description,
      iconName: cat.iconName,
      isActive: cat.isActive,
      servicesCount: cat._count.services,
    })
  );

  return <CategoryCatalogClient categories={serializedCategories} />;
}

export default function AdminCategoriesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl animate-pulse space-y-6">
          <div className="h-10 w-64 rounded-xl bg-white" />
          <div className="h-44 rounded-2xl bg-white" />
          <div className="h-72 rounded-2xl bg-white" />
        </div>
      }
    >
      <CategoriesContent />
    </Suspense>
  );
}