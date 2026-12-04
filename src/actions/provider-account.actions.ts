"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { prisma } from "@/lib/prisma";

/**
 * Acciones de cuenta del PROVIDER (Profile, Messages, Settings).
 *
 * Reutilizamos de otros archivos, sin duplicarlos:
 *  - `switchUserRoleAction`  (homeowner.actions.ts) -> cambio PROVIDER <-> HOMEOWNER
 *  - `sendPhoneOtp` / `verifyPhoneOtp` (auth.actions.ts) -> re-verificación de teléfono
 *  - `setOperationalStatus` (provider-orders.actions.ts) -> interruptor Active/Offline
 */

export type ProviderActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

// Letras (con acentos), espacios, apóstrofes, puntos y guiones. Sin números ni símbolos.
const NAME_REGEX = /^\p{L}[\p{L}\s'.-]*$/u;

// ---------------------------------------------------------------------------
// Contexto de seguridad: la identidad SIEMPRE sale de la sesión, nunca del cliente
// ---------------------------------------------------------------------------
async function getProviderContext() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: { provider: true },
  });

  if (
    !dbUser ||
    dbUser.role !== "PROVIDER" ||
    dbUser.status !== "ACTIVE" ||
    dbUser.deletedAt !== null ||
    !dbUser.provider
  ) {
    return null;
  }

  return { supabase, authUser: user, dbUser, provider: dbUser.provider };
}

const UNAUTHORIZED: ProviderActionResult = {
  ok: false,
  error: "Unauthorized. Please sign in again.",
};

function revalidateProviderPortal() {
  revalidatePath("/provider", "layout");
}

// ==========================================
// 1. PROFILE (nombre, "About me" y foto)
// ==========================================
export async function updateProviderProfileAction(input: {
  firstName: string;
  lastName: string;
  aboutMe: string;
}): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const aboutMe = input.aboutMe.trim();

    if (
      !firstName ||
      !lastName ||
      firstName.length > 60 ||
      lastName.length > 60 ||
      !NAME_REGEX.test(firstName) ||
      !NAME_REGEX.test(lastName)
    ) {
      return { ok: false, error: "Please enter a valid name." };
    }

    if (aboutMe.length > 500) {
      return {
        ok: false,
        error: "The 'About me' section cannot exceed 500 characters.",
      };
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: ctx.dbUser.id },
        data: { firstName, lastName },
      }),
      prisma.provider.update({
        where: { id: ctx.provider.id },
        data: { aboutMe: aboutMe || null },
      }),
    ]);

    revalidateProviderPortal();
    return { ok: true, message: "Profile updated successfully." };
  } catch (err) {
    console.error("[updateProviderProfileAction]", err);
    return { ok: false, error: "Could not update profile. Please try again." };
  }
}

export async function updateProviderAvatarAction(
  avatarUrl: string,
): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    // Solo aceptamos fotos del bucket público 'avatars' dentro de la carpeta del propio usuario
    const expectedPrefix = `/storage/v1/object/public/avatars/${ctx.authUser.id}/`;
    if (!avatarUrl.includes(expectedPrefix)) {
      return { ok: false, error: "Invalid file format or size exceeded." };
    }

    await prisma.user.update({
      where: { id: ctx.dbUser.id },
      data: { avatarUrl },
    });

    revalidateProviderPortal();
    return { ok: true, message: "Profile photo updated successfully." };
  } catch (err) {
    console.error("[updateProviderAvatarAction]", err);
    return { ok: false, error: "Could not update your photo. Please try again." };
  }
}

// ==========================================
// 1.b TARIFAS por servicio
// ==========================================
export async function updateServiceRatesAction(
  rates: { serviceId: string; hourlyRate: number }[],
): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    if (!Array.isArray(rates) || rates.length === 0) {
      return { ok: false, error: "There are no rates to save." };
    }

    // Validamos TODO en el servidor: el navegador se puede manipular
    for (const r of rates) {
      const cents = Math.round(r.hourlyRate * 100);
      if (
        !Number.isFinite(r.hourlyRate) ||
        r.hourlyRate < 1 ||
        r.hourlyRate > 10000 ||
        Math.abs(r.hourlyRate * 100 - cents) > 1e-6
      ) {
        return {
          ok: false,
          error: "Each rate must be between $1.00 and $10,000.00 (max 2 decimals).",
        };
      }
    }

    // Solo servicios que pertenecen a este provider
    const owned = await prisma.providerService.findMany({
      where: {
        providerId: ctx.provider.id,
        id: { in: rates.map((r) => r.serviceId) },
      },
      select: { id: true },
    });
    if (owned.length !== new Set(rates.map((r) => r.serviceId)).size) {
      return { ok: false, error: "One or more services were not found." };
    }

    await prisma.$transaction(
      rates.map((r) =>
        prisma.providerService.update({
          where: { id: r.serviceId },
          data: { hourlyRate: r.hourlyRate.toFixed(2) },
        }),
      ),
    );

    revalidateProviderPortal();
    revalidatePath("/homeowner", "layout");
    return { ok: true, message: "Rates updated successfully." };
  } catch (err) {
    console.error("[updateServiceRatesAction]", err);
    return { ok: false, error: "Could not update rates. Please try again." };
  }
}

// ==========================================
// 2. MESSAGES: bandeja de notificaciones
// ==========================================
export async function markProviderNotificationReadAction(
  notificationId: string,
): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    // updateMany con userId: nadie puede marcar notificaciones ajenas
    await prisma.notification.updateMany({
      where: { id: notificationId, userId: ctx.dbUser.id },
      data: { isRead: true },
    });

    revalidateProviderPortal();
    return { ok: true };
  } catch (err) {
    console.error("[markProviderNotificationReadAction]", err);
    return { ok: false, error: "Could not mark notification as read." };
  }
}

export async function markAllProviderNotificationsReadAction(): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    await prisma.notification.updateMany({
      where: { userId: ctx.dbUser.id, isRead: false },
      data: { isRead: true },
    });

    revalidateProviderPortal();
    return { ok: true };
  } catch (err) {
    console.error("[markAllProviderNotificationsReadAction]", err);
    return { ok: false, error: "Could not update notifications." };
  }
}

// ==========================================
// 3. SETTINGS: contraseña
// ==========================================
export async function updateProviderPasswordAction(input: {
  newPassword: string;
  confirmPassword: string;
}): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    if (input.newPassword.length < 8) {
      return {
        ok: false,
        error: "Password must be at least 8 characters long.",
      };
    }
    if (input.newPassword !== input.confirmPassword) {
      return { ok: false, error: "Passwords do not match." };
    }

    const { error } = await ctx.supabase.auth.updateUser({
      password: input.newPassword,
    });
    if (error) return { ok: false, error: error.message };

    return { ok: true, message: "Password updated successfully." };
  } catch (err) {
    console.error("[updateProviderPasswordAction]", err);
    return { ok: false, error: "Could not update password." };
  }
}

// ==========================================
// 4. SETTINGS: desactivar cuenta (SOFT DELETE)
// ==========================================
export async function softDeleteProviderAccountAction(): Promise<ProviderActionResult> {
  try {
    const ctx = await getProviderContext();
    if (!ctx) return UNAUTHORIZED;

    const openOrders = await prisma.serviceOrder.count({
      where: {
        providerId: ctx.provider.id,
        status: { in: ["PENDING", "ACCEPTED", "IN_PROGRESS"] },
      },
    });
    if (openOrders > 0) {
      return {
        ok: false,
        error:
          "You cannot deactivate your account while you have pending or active orders.",
      };
    }

    // Soft Delete: nunca borramos físicamente. Además lo sacamos del mapa (OFFLINE).
    await prisma.$transaction([
      prisma.user.update({
        where: { id: ctx.dbUser.id },
        data: { status: "DELETED", deletedAt: new Date() },
      }),
      prisma.provider.update({
        where: { id: ctx.provider.id },
        data: { operationalStatus: "OFFLINE" },
      }),
    ]);

    // Invalidamos la sesión de inmediato: el middleware lee app_metadata.status
    try {
      const admin = createAdminClient();
      await admin.auth.admin.updateUserById(ctx.authUser.id, {
        app_metadata: { ...ctx.authUser.app_metadata, status: "DELETED" },
      });
    } catch (err) {
      console.error("[softDeleteProviderAccountAction] metadata sync", err);
    }
    await ctx.supabase.auth.signOut();

    return { ok: true };
  } catch (err) {
    console.error("[softDeleteProviderAccountAction]", err);
    return {
      ok: false,
      error: "Could not deactivate account. Please try again.",
    };
  }
}
