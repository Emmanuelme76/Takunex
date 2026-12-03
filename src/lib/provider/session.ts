import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export const requireProvider = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const dbUser = await prisma.user.findUnique({
    where: { supabaseAuthId: user.id },
    include: { provider: true },
  });

  if (!dbUser || dbUser.role !== "PROVIDER" || !dbUser.provider)
    redirect("/login");

  return { dbUser, provider: dbUser.provider };
});
