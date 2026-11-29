"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { logoutUser } from "@/actions/auth.actions";

interface AdminShellProps {
  userName: string;
  userEmail: string;
  role: "ADMIN" | "SUPER_ADMIN";
  avatarUrl?: string | null;
  pendingKycCount?: number;
  children: React.ReactNode;
}

const ADMIN_NAV_ITEMS = [
  {
    label: "Home",
    href: "/admin/dashboard",
    iconPath:
      "M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6h-5v6H4a1 1 0 01-1-1v-9.5z",
  },
  {
    label: "User Management",
    href: "/admin/users",
    iconPath:
      "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  },
  {
    label: "Pending Verifications",
    href: "/admin/verifications",
    iconPath:
      "M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z",
    showBadge: true,
  },
  {
    label: "System Metrics",
    href: "/admin/finance",
    iconPath:
      "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  },
  {
    label: "Admin Roles",
    href: "/admin/audit-logs",
    iconPath:
      "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  },
  {
    label: "Settings",
    href: "/admin/categories",
    iconPath:
      "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z",
  },
];

export function AdminShell({
  userName,
  userEmail,
  role,
  avatarUrl,
  pendingKycCount = 0,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [userSearch, setUserSearch] = useState(searchParams.get("q") ?? "");
  const [menuOpen, setMenuOpen] = useState(false);

  const currentRange = searchParams.get("range") ?? "30d";

  const handleSearchUsers = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = userSearch.trim();
    if (!trimmed) {
      router.push("/admin/users");
      return;
    }
    router.push(`/admin/users?q=${encodeURIComponent(trimmed)}`);
  };

  const handleRangeChange = (nextRange: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", nextRange);
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleSignOut = async () => {
    await logoutUser();
    window.location.href = "/login";
  };

  return (
    <div className="flex min-h-screen bg-tx-canvas">
      {/* Sidebar fijo izquierdo (#00171F) */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between bg-tx-ink text-white md:flex">
        <div>
          <div className="flex h-32 items-center px-6 pt-3">
            <Link
              href="/admin/dashboard"
              className="flex items-center"
              aria-label="Takunex Admin Home"
            >
              <img
                src="/logo-tx.svg"
                alt="Takunex"
                className="h-20 w-auto object-contain"
              />
            </Link>
          </div>

          <nav className="mt-2 space-y-1">
            {ADMIN_NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between border-l-4 px-5 py-3.5 text-sm font-medium transition ${
                    isActive
                      ? "border-tx-sky bg-tx-navy text-tx-sky"
                      : "border-transparent text-white/90 hover:bg-tx-navy/50 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-3.5">
                    <svg
                      className={`h-5 w-5 shrink-0 ${
                        isActive ? "text-tx-sky" : "text-white"
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={1.8}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d={item.iconPath}
                      />
                    </svg>
                    <span className="leading-tight">{item.label}</span>
                  </span>

                  {item.showBadge && pendingKycCount > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-tx-ink">
                      {pendingKycCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1 border-t border-white/10 p-4">
          <Link
            href="/admin/moderation"
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition ${
              pathname.startsWith("/admin/moderation")
                ? "bg-tx-navy text-tx-sky"
                : "text-tx-gray hover:bg-tx-navy hover:text-white"
            }`}
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span>Flagged Reviews</span>
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-tx-gray transition hover:bg-tx-navy hover:text-white cursor-pointer"
          >
            <svg
              className="h-4 w-4 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6A2.25 2.25 0 005.25 5.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9"
              />
            </svg>
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Columna derecha: Topbar azul (#003459) + Contenido */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-20 items-center justify-between gap-4 bg-tx-navy px-6 md:px-8">
          <form onSubmit={handleSearchUsers} className="w-full max-w-md">
            <div className="relative flex items-center">
              <svg
                className="pointer-events-none absolute left-4 h-5 w-5 text-tx-gray-light"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users"
                className="w-full rounded-full bg-white py-2.5 pl-12 pr-4 text-sm text-tx-black placeholder-tx-gray-muted shadow-xs focus:outline-none focus:ring-2 focus:ring-tx-sky"
              />
            </div>
          </form>

          <div className="flex items-center gap-4">
            <div className="hidden sm:block">
              <label htmlFor="adminDateRange" className="sr-only">
                Date range
              </label>
              <select
                id="adminDateRange"
                value={currentRange}
                onChange={(e) => handleRangeChange(e.target.value)}
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-tx-black shadow-xs focus:outline-none focus:ring-2 focus:ring-tx-sky cursor-pointer"
              >
                <option value="7d">Date range: Last 7 Days</option>
                <option value="30d">Date range: Last 30 Days</option>
                <option value="6m">Date range: Last 6 Months</option>
                <option value="all">Date range: All Time</option>
              </select>
            </div>

            <Link
              href="/admin/verifications"
              aria-label="Pending verifications"
              className="relative rounded-full p-2 transition hover:bg-tx-ink/40"
            >
              <img
                src="/notifications-outline%201.svg"
                alt="Notifications"
                className="h-6 w-6 object-contain"
              />
              {pendingKycCount > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-tx-navy" />
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-label="Admin menu"
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white/25 bg-white transition hover:border-tx-sky cursor-pointer"
              >
                <img
                  src={avatarUrl || "/profile.svg"}
                  alt={userName || "Admin profile"}
                  className="h-full w-full object-cover"
                />
              </button>

              {menuOpen && (
                <div className="absolute right-0 z-30 mt-2 w-60 rounded-xl border border-tx-gray-light bg-white py-2 shadow-lg">
                  <div className="border-b border-tx-canvas px-4 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-tx-black">
                        {userName}
                      </p>
                      <span className="rounded bg-tx-navy px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {role}
                      </span>
                    </div>
                    <p className="truncate text-xs text-tx-gray-dark">
                      {userEmail}
                    </p>
                  </div>
                  <Link
                    href="/admin/audit-logs"
                    onClick={() => setMenuOpen(false)}
                    className="block px-4 py-2 text-xs font-medium text-tx-ink hover:bg-tx-canvas"
                  >
                    Admin Roles &amp; Audit Logs
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="block w-full px-4 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}