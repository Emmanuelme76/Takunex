import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export interface AuthenticatedAdminContext {
  authUserId: string;
  userId: string;
  administratorId: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: "ADMIN" | "SUPER_ADMIN";
}

export async function getAuthenticatedAdminContext(): Promise<AuthenticatedAdminContext | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: { administrator: true },
  });

  if (
    !dbUser ||
    dbUser.status !== "ACTIVE" ||
    dbUser.deletedAt !== null ||
    (dbUser.role !== "ADMIN" && dbUser.role !== "SUPER_ADMIN")
  ) {
    return null;
  }

  // Garantizamos el perfil Administrator para poder firmar registros en AuditLog
  const administrator =
    dbUser.administrator ??
    (await prisma.administrator.create({
      data: { userId: dbUser.id },
    }));

  return {
    authUserId: user.id,
    userId: dbUser.id,
    administratorId: administrator.id,
    fullName: `${dbUser.firstName} ${dbUser.lastName}`.trim(),
    email: dbUser.email,
    avatarUrl: dbUser.avatarUrl,
    role: dbUser.role,
  };
}