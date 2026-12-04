import { SignOutButton } from "@/components/auth/SignOutButton";
import { connection } from "next/server";
import Image from "next/image";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireProvider } from "@/lib/provider/session";
import { StatusToggle } from "./StatusToggle";
import { BellIcon, SearchIcon } from "./icons";

export async function Topbar() {
    await connection();
    const { dbUser, provider } = await requireProvider();
  const unread = await prisma.notification.count({
    where: { userId: dbUser.id, isRead: false },
  });

  return (
    <header className="flex items-center gap-4 bg-tx-navy px-4 py-3 md:px-6">
      {/* Decorativo por ahora: en Figma existe, pero a un provider no le aplica buscar */}
      <div className="relative hidden max-w-md flex-1 sm:block">
        <SearchIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-tx-gray-muted" />
        <input
          type="search"
          disabled
          placeholder="Find a Provider ..."
          aria-label="Search"
          className="w-full rounded-full bg-white py-2 pl-10 pr-4 text-sm text-tx-ink placeholder:text-tx-gray-muted"
        />
      </div>

      <div className="ml-auto flex items-center gap-4">
        <SignOutButton />
        {/* key: si el estado cambia en el servidor (ej. pasa a BUSY), el toggle se reinicia */}
        <StatusToggle
          key={provider.operationalStatus}
          initial={provider.operationalStatus}
          canGoActive={provider.verificationStatus === "APPROVED"}
        />

        <Link href="/provider/messages" aria-label="Notifications" className="relative text-white">
          <BellIcon className="h-6 w-6" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-tx-error" />
          )}
        </Link>

        <Link
          href="/provider/profile"
          aria-label="My profile"
          className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-tx-gray-light text-sm font-bold text-tx-navy"
        >
          {dbUser.avatarUrl ? (
            <Image src={dbUser.avatarUrl} alt="Your profile picture" fill unoptimized className="object-cover" />
          ) : (
            <span>{dbUser.firstName.charAt(0)}</span>
          )}
        </Link>
      </div>
    </header>
  );
}