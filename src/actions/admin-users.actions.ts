"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";

export interface AdminUserActionResult {
  success: boolean;
  error?: string;
}

function formatExpirationDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/**
 * Cambia el estado de una cuenta (ACTIVE, SUSPENDED, BANNED, DELETED - Soft Delete):
 * - No bloquea el login con `ban_duration` en Supabase Auth para permitir que el usuario
 *   inicie sesión y sea redirigido a `/account-restricted` con su motivo y fecha exacta.
 * - Guarda `status` y `suspended_until` en `app_metadata` (alineado al middleware) y en PostgreSQL.
 */
export async function updateUserAccountStatus(input: {
  targetUserId: string;
  nextStatus: "ACTIVE" | "SUSPENDED" | "BANNED" | "DELETED";
  reason?: string;
  suspensionDays?: number;
}): Promise<AdminUserActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  if (input.targetUserId === admin.userId) {
    return {
      success: false,
      error: "You cannot suspend, ban, or delete your own active admin account.",
    };
  }

  const trimmedReason = input.reason?.trim() ?? "";
  if (input.nextStatus !== "ACTIVE" && trimmedReason.length < 5) {
    return {
      success: false,
      error: "Please provide a clear reason (at least 5 characters).",
    };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: input.targetUserId },
  });

  if (!targetUser) {
    return { success: false, error: "Target user not found." };
  }

  if (targetUser.role === "SUPER_ADMIN" && admin.role !== "SUPER_ADMIN") {
    return {
      success: false,
      error: "Only a SUPER_ADMIN can modify the status of another SUPER_ADMIN.",
    };
  }

  const isReactivating = input.nextStatus === "ACTIVE";
  const isSuspension = input.nextStatus === "SUSPENDED";
  const isSoftDelete = input.nextStatus === "DELETED";

  const validDays =
    isSuspension && input.suspensionDays && input.suspensionDays >= 1
      ? Math.min(Math.floor(input.suspensionDays), 365)
      : 7;

  const suspendedUntilDate = isSuspension
    ? new Date(Date.now() + validDays * 24 * 60 * 60 * 1000)
    : null;

  const formattedLiftDate = suspendedUntilDate
    ? formatExpirationDate(suspendedUntilDate)
    : null;

  const storedReason = isReactivating
    ? null
    : isSuspension && formattedLiftDate
      ? `Suspended for ${validDays} day${validDays === 1 ? "" : "s"} (until ${formattedLiftDate}) — ${trimmedReason}`
      : trimmedReason;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: {
        status: input.nextStatus,
        banReason: storedReason,
        deletedAt: isSoftDelete
          ? new Date()
          : isReactivating
            ? null
            : targetUser.deletedAt,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: isReactivating
          ? "REACTIVATE_USER"
          : isSoftDelete
            ? "SOFT_DELETE_USER"
            : input.nextStatus === "BANNED"
              ? "BAN_USER"
              : "SUSPEND_USER",
        targetId: targetUser.id,
        details: isReactivating
          ? `Reactivated user ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}).`
          : isSuspension && formattedLiftDate
            ? `Suspended ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}) for ${validDays} day(s) until ${formattedLiftDate}. Reason: ${trimmedReason}`
            : `Set status ${input.nextStatus} for ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}). Reason: ${trimmedReason}`,
      },
    });

    if (!isSoftDelete) {
      await tx.notification.create({
        data: {
          userId: targetUser.id,
          title: isReactivating
            ? "Account Reactivated"
            : isSuspension
              ? `Account Temporarily Suspended (${validDays} day${validDays === 1 ? "" : "s"})`
              : "Account Permanently Banned",
          message: isReactivating
            ? "Your Takunex account has been reactivated. You may resume normal activity."
            : isSuspension && formattedLiftDate
              ? `Your account has been temporarily suspended for ${validDays} day${validDays === 1 ? "" : "s"}. Your suspension will be lifted on ${formattedLiftDate}. Reason: ${trimmedReason}`
              : `Your account has been permanently banned due to policy violations. Reason: ${trimmedReason}`,
          metadata: {
            category: "ACCOUNT_MODERATION",
            status: input.nextStatus,
            ...(suspendedUntilDate
              ? {
                  suspensionDays: validDays,
                  suspendedUntil: suspendedUntilDate.toISOString(),
                }
              : {}),
          },
        },
      });
    }
  });

  // Aseguramos ban_duration: "none" y escribimos metadata.status para que el middleware redirija a /account-restricted
  try {
    const supabaseAdmin = createAdminClient();
    const { data: existingAuth } =
      await supabaseAdmin.auth.admin.getUserById(targetUser.supabaseAuthId);
    const currentMeta = existingAuth?.user?.app_metadata ?? {};

    await supabaseAdmin.auth.admin.updateUserById(targetUser.supabaseAuthId, {
      ban_duration: "none",
      app_metadata: {
        ...currentMeta,
        status: input.nextStatus,
        suspended_until: suspendedUntilDate
          ? suspendedUntilDate.toISOString()
          : null,
      },
    });
  } catch {
    // PostgreSQL ya quedó actualizado
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${targetUser.id}`);
  revalidatePath("/admin/audit-logs");

  return { success: true };
}

/**
 * Permite exclusivamente a un SUPER_ADMIN promover o degradar el rol de un usuario.
 */
export async function updateUserSystemRole(input: {
  targetUserId: string;
  nextRole: "HOMEOWNER" | "PROVIDER" | "ADMIN";
}): Promise<AdminUserActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  if (admin.role !== "SUPER_ADMIN") {
    return {
      success: false,
      error: "Only a SUPER_ADMIN can assign or revoke administrative roles.",
    };
  }

  if (input.targetUserId === admin.userId) {
    return {
      success: false,
      error: "You cannot change your own SUPER_ADMIN role.",
    };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: input.targetUserId },
    include: { administrator: true, homeowner: true },
  });

  if (!targetUser) {
    return { success: false, error: "Target user not found." };
  }

  if (targetUser.role === "SUPER_ADMIN") {
    return {
      success: false,
      error: "Cannot downgrade another SUPER_ADMIN from this panel.",
    };
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: { role: input.nextRole },
    });

    if (input.nextRole === "ADMIN" && !targetUser.administrator) {
      await tx.administrator.create({
        data: { userId: targetUser.id },
      });
    }

    if (input.nextRole === "HOMEOWNER" && !targetUser.homeowner) {
      await tx.homeowner.create({
        data: { userId: targetUser.id },
      });
    }

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: "CHANGE_USER_ROLE",
        targetId: targetUser.id,
        details: `Changed role of ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}) from ${targetUser.role} to ${input.nextRole}.`,
      },
    });
  });

  try {
    const supabaseAdmin = createAdminClient();
    const { data: existingAuth } =
      await supabaseAdmin.auth.admin.getUserById(targetUser.supabaseAuthId);
    const currentMeta = existingAuth?.user?.app_metadata ?? {};

    await supabaseAdmin.auth.admin.updateUserById(targetUser.supabaseAuthId, {
      app_metadata: {
        ...currentMeta,
        role: input.nextRole,
      },
    });
  } catch {
    // PostgreSQL ya quedó actualizado
  }

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${targetUser.id}`);
  revalidatePath("/admin/audit-logs");

  return { success: true };
}

/**
 * Permite a un administrador editar Name, Email y Phone Number de un usuario
 * desde /admin/users/[userId], sincronizando PostgreSQL, Supabase Auth y AuditLog.
 */
export async function updateUserProfileDetails(input: {
  targetUserId: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
}): Promise<AdminUserActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const email = input.email.toLowerCase().trim();
  const cleanPhone = input.phoneNumber.trim();

  if (!firstName || !lastName || !email) {
    return {
      success: false,
      error: "First name, last name, and email are required.",
    };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: input.targetUserId },
  });

  if (!targetUser) {
    return { success: false, error: "User not found." };
  }

  if (
    targetUser.role === "SUPER_ADMIN" &&
    admin.role !== "SUPER_ADMIN" &&
    targetUser.id !== admin.userId
  ) {
    return {
      success: false,
      error: "Only a SUPER_ADMIN can edit another SUPER_ADMIN profile.",
    };
  }

  if (email !== targetUser.email) {
    const emailTaken = await prisma.user.findUnique({ where: { email } });
    if (emailTaken) {
      return {
        success: false,
        error: "Another account is already using this email address.",
      };
    }
  }

  if (cleanPhone && cleanPhone !== targetUser.phoneNumber) {
    const phoneTaken = await prisma.user.findFirst({
      where: {
        phoneNumber: cleanPhone,
        id: { not: targetUser.id },
      },
    });
    if (phoneTaken) {
      return {
        success: false,
        error: "Another account is already linked to this phone number.",
      };
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: {
        firstName,
        lastName,
        email,
        phoneNumber: cleanPhone || null,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: "EDIT_USER_PROFILE",
        targetId: targetUser.id,
        details: `Updated profile details for ${firstName} ${lastName} (${email}).`,
      },
    });
  });

  if (email !== targetUser.email) {
    try {
      const supabaseAdmin = createAdminClient();
      await supabaseAdmin.auth.admin.updateUserById(targetUser.supabaseAuthId, {
        email,
        email_confirm: true,
      });
    } catch {
      // PostgreSQL ya quedó actualizado
    }
  }

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${targetUser.id}`);
  revalidatePath("/admin/audit-logs");

  return { success: true };
}

/**
 * Permite a un administrador subir o eliminar la foto de perfil de un usuario
 * en el bucket `avatars` de Supabase Storage, actualizando `User.avatarUrl` y `AuditLog`.
 */
export async function updateUserAvatarByAdmin(
  formData: FormData
): Promise<AdminUserActionResult & { avatarUrl?: string | null }> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const targetUserId = String(formData.get("targetUserId") ?? "").trim();
  const removeAvatar = formData.get("removeAvatar") === "true";
  const file = formData.get("avatarFile") as File | null;

  if (!targetUserId) {
    return { success: false, error: "Missing target user ID." };
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
  });

  if (!targetUser) {
    return { success: false, error: "User not found." };
  }

  if (
    targetUser.role === "SUPER_ADMIN" &&
    admin.role !== "SUPER_ADMIN" &&
    targetUser.id !== admin.userId
  ) {
    return {
      success: false,
      error: "Only a SUPER_ADMIN can update another SUPER_ADMIN's avatar.",
    };
  }

  const supabaseAdmin = createAdminClient();
  let nextAvatarUrl: string | null = null;

  if (!removeAvatar) {
    if (!file || file.size === 0) {
      return { success: false, error: "Please select a valid image file." };
    }

    const allowedMimeTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/gif",
    ];
    if (!allowedMimeTypes.includes(file.type)) {
      return {
        success: false,
        error: "Only JPG, PNG, WEBP, or GIF images are allowed.",
      };
    }

    const maxBytes = 5 * 1024 * 1024; // 5 MB
    if (file.size > maxBytes) {
      return {
        success: false,
        error: "Image size must be 5 MB or less.",
      };
    }

    const extension = file.name.split(".").pop()?.toLowerCase() || "png";
    const filePath = `${targetUser.supabaseAuthId}/admin-avatar-${Date.now()}.${extension}`;
    const arrayBuffer = await file.arrayBuffer();

    const { error: uploadError } = await supabaseAdmin.storage
      .from("avatars")
      .upload(filePath, Buffer.from(arrayBuffer), {
        contentType: file.type,
        upsert: true,
      });

    if (uploadError) {
      return {
        success: false,
        error: `Storage upload failed: ${uploadError.message}`,
      };
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from("avatars")
      .getPublicUrl(filePath);

    nextAvatarUrl = publicUrlData.publicUrl;
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: targetUser.id },
      data: { avatarUrl: nextAvatarUrl },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: removeAvatar ? "REMOVE_USER_AVATAR" : "UPDATE_USER_AVATAR",
        targetId: targetUser.id,
        details: removeAvatar
          ? `Removed profile photo for ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}).`
          : `Updated profile photo for ${targetUser.firstName} ${targetUser.lastName} (${targetUser.email}).`,
      },
    });
  });

  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${targetUser.id}`);
  revalidatePath("/admin/audit-logs");

  return { success: true, avatarUrl: nextAvatarUrl };
}