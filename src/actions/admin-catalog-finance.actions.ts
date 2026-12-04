"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";

export interface CatalogActionResult {
  success: boolean;
  error?: string;
}

/**
 * Crea una nueva categoría de servicio en `ServiceCategory` y deja traza en `AuditLog`.
 */
export async function createServiceCategory(input: {
  name: string;
  description?: string;
  iconName?: string;
}): Promise<CatalogActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const name = input.name.trim();
  const description = input.description?.trim() || null;
  const iconName = input.iconName?.trim() || null;

  if (name.length < 2) {
    return {
      success: false,
      error: "Category name must be at least 2 characters long.",
    };
  }

  const existing = await prisma.serviceCategory.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
  });

  if (existing) {
    return {
      success: false,
      error: `Category "${existing.name}" already exists.`,
    };
  }

  await prisma.$transaction(async (tx) => {
    const created = await tx.serviceCategory.create({
      data: {
        name,
        description,
        iconName,
        isActive: true,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: "CREATE_SERVICE_CATEGORY",
        targetId: created.id,
        details: `Created service category "${created.name}".`,
      },
    });
  });

  revalidatePath("/admin/categories");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/audit-logs");

  return { success: true };
}

/**
 * Edita nombre, descripción o ícono de una categoría existente.
 */
export async function updateServiceCategory(input: {
  categoryId: string;
  name: string;
  description?: string;
  iconName?: string;
}): Promise<CatalogActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const name = input.name.trim();
  const description = input.description?.trim() || null;
  const iconName = input.iconName?.trim() || null;

  if (name.length < 2) {
    return {
      success: false,
      error: "Category name must be at least 2 characters long.",
    };
  }

  const category = await prisma.serviceCategory.findUnique({
    where: { id: input.categoryId },
  });

  if (!category) {
    return { success: false, error: "Service category not found." };
  }

  const duplicate = await prisma.serviceCategory.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      id: { not: category.id },
    },
  });

  if (duplicate) {
    return {
      success: false,
      error: `Another category is already named "${duplicate.name}".`,
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.serviceCategory.update({
      where: { id: category.id },
      data: {
        name,
        description,
        iconName,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: "UPDATE_SERVICE_CATEGORY",
        targetId: category.id,
        details: `Updated category "${category.name}" -> "${name}".`,
      },
    });
  });

  revalidatePath("/admin/categories");
  revalidatePath("/admin/audit-logs");

  return { success: true };
}

/**
 * Activa o desactiva (`isActive`) una categoría en el catálogo sin romper
 * servicios ni órdenes históricas asociadas.
 */
export async function toggleServiceCategoryStatus(
  categoryId: string
): Promise<CatalogActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const category = await prisma.serviceCategory.findUnique({
    where: { id: categoryId },
  });

  if (!category) {
    return { success: false, error: "Service category not found." };
  }

  const nextActive = !category.isActive;

  await prisma.$transaction(async (tx) => {
    await tx.serviceCategory.update({
      where: { id: category.id },
      data: { isActive: nextActive },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: nextActive
          ? "ENABLE_SERVICE_CATEGORY"
          : "DISABLE_SERVICE_CATEGORY",
        targetId: category.id,
        details: `${nextActive ? "Activated" : "Deactivated"} service category "${category.name}".`,
      },
    });
  });

  revalidatePath("/admin/categories");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/audit-logs");

  return { success: true };
}