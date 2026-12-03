"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedAdminContext } from "@/lib/admin-auth";

export interface KycActionResult {
  success: boolean;
  error?: string;
}

export interface SignedKycDocumentResult {
  success: boolean;
  signedUrl?: string;
  error?: string;
}

/**
 * Genera una URL firmada temporal (15 minutos) para visualizar un documento
 * alojado en el bucket privado `provider-documents`.
 */
export async function getProviderDocumentSignedUrl(
  documentId: string
): Promise<SignedKycDocumentResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const doc = await prisma.providerDocument.findUnique({
    where: { id: documentId },
  });

  if (!doc) {
    return { success: false, error: "Document record not found." };
  }

  if (
    doc.storagePath.startsWith("http://") ||
    doc.storagePath.startsWith("https://")
  ) {
    return { success: true, signedUrl: doc.storagePath };
  }

  const cleanPath = doc.storagePath.replace(/^provider-documents\//, "");

  try {
    const supabaseAdmin = createAdminClient();
    const { data, error } = await supabaseAdmin.storage
      .from("provider-documents")
      .createSignedUrl(cleanPath, 60 * 15);

    if (error || !data?.signedUrl) {
      return {
        success: false,
        error:
          error?.message ||
          "Could not generate signed URL from bucket provider-documents.",
      };
    }

    return { success: true, signedUrl: data.signedUrl };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Unexpected error signing document URL.",
    };
  }
}

/**
 * Aprueba o rechaza la solicitud KYC de un proveedor:
 * 1. Actualiza Provider.verificationStatus (y rejectionReason si aplica).
 * 2. Crea registro inmutable en AuditLog firmado por Administrator.id.
 * 3. Crea Notification para el User del proveedor.
 * 4. Sincroniza app_metadata.provider_status en Supabase Auth.
 */
export async function reviewProviderKycApplication(input: {
  providerId: string;
  decision: "APPROVED" | "DECLINED";
  rejectionReason?: string;
}): Promise<KycActionResult> {
  const admin = await getAuthenticatedAdminContext();
  if (!admin) {
    return { success: false, error: "Unauthorized admin session." };
  }

  const trimmedReason = input.rejectionReason?.trim() ?? "";
  if (input.decision === "DECLINED" && trimmedReason.length < 5) {
    return {
      success: false,
      error: "Please provide a clear rejection reason (at least 5 characters).",
    };
  }

  const provider = await prisma.provider.findUnique({
    where: { id: input.providerId },
    include: {
      user: {
        select: {
          id: true,
          supabaseAuthId: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
    },
  });

  if (!provider) {
    return { success: false, error: "Provider profile not found." };
  }

  const isApproved = input.decision === "APPROVED";

  await prisma.$transaction(async (tx) => {
    await tx.provider.update({
      where: { id: provider.id },
      data: {
        verificationStatus: input.decision,
        rejectionReason: isApproved ? null : trimmedReason,
      },
    });

    await tx.auditLog.create({
      data: {
        adminId: admin.administratorId,
        action: isApproved ? "APPROVE_PROVIDER_KYC" : "DECLINE_PROVIDER_KYC",
        targetId: provider.id,
        details: isApproved
          ? `Approved KYC verification for ${provider.user.firstName} ${provider.user.lastName} (${provider.user.email}).`
          : `Declined KYC verification for ${provider.user.firstName} ${provider.user.lastName} (${provider.user.email}). Reason: ${trimmedReason}`,
      },
    });

    await tx.notification.create({
      data: {
        userId: provider.user.id,
        title: isApproved
          ? "Identity Verified — Account Approved"
          : "Verification Requires Attention",
        message: isApproved
          ? "Congratulations! Your KYC documents have been approved. You can now publish services and accept orders on Takunex."
          : `Your verification documents were declined. Reason: ${trimmedReason}. Please update your documents and resubmit.`,
        metadata: {
          category: "KYC_VERIFICATION",
          status: input.decision,
          actionUrl: "/provider/onboarding",
          ...(isApproved ? {} : { rejectionReason: trimmedReason }),
        },
      },
    });
  });

  try {
    const supabaseAdmin = createAdminClient();
    const { data: existingAuth } =
      await supabaseAdmin.auth.admin.getUserById(provider.user.supabaseAuthId);

    const currentMeta = existingAuth?.user?.app_metadata ?? {};
    await supabaseAdmin.auth.admin.updateUserById(
      provider.user.supabaseAuthId,
      {
        app_metadata: {
          ...currentMeta,
          provider_status: input.decision,
        },
      }
    );
  } catch {
    // PostgreSQL ya quedó actualizado
  }

  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/verifications");
  revalidatePath("/admin/audit-logs");

  return { success: true };
}