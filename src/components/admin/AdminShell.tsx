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

type NavIconType =
  | "home-svg"
  | "users-stacked-svg"
  | "pending-svg"
  | "metrics-svg"
  | "admin-roles-pencil"
  | "settings-svg";

interface AdminNavItem {
  label: string;
  href: string;
  iconType: NavIconType;
  showBadge?: boolean;
}

const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    label: "Home",
    href: "/admin/dashboard",
    iconType: "home-svg",
  },
  {
    label: "User Management",
    href: "/admin/users",
    iconType: "users-stacked-svg",
  },
  {
    label: "Pending Verifications",
    href: "/admin/verifications",
    iconType: "pending-svg",
    showBadge: true,
  },
  {
    label: "System Metrics",
    href: "/admin/finance",
    iconType: "metrics-svg",
  },
  {
    label: "Admin Roles",
    href: "/admin/audit-logs",
    iconType: "admin-roles-pencil",
  },
  {
    label: "Settings",
    href: "/admin/categories",
    iconType: "settings-svg",
  },
];

// Convierte SVGs negros a blanco en inactivo y a #00A8E8 (tx-sky) en activo
const ACTIVE_SVG_FILTER =
  "[filter:brightness(0)_saturate(100%)_invert(56%)_sepia(88%)_saturate(2245%)_hue-rotate(165deg)_brightness(96%)_contrast(101%)]";
const INACTIVE_SVG_FILTER = "[filter:brightness(0)_invert(1)]";

function NavItemIcon({
  type,
  isActive,
}: {
  type: NavIconType;
  isActive: boolean;
}) {
  const filterClass = isActive ? ACTIVE_SVG_FILTER : INACTIVE_SVG_FILTER;

  if (type === "home-svg") {
    return (
      <img
        src="/home-si-rellenar%201.svg"
        alt=""
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 object-contain transition ${filterClass}`}
      />
    );
  }

  if (type === "users-stacked-svg") {
    return (
      <span className="relative flex h-5 w-6 shrink-0 items-center">
        <img
          src="/Profile%20side%20bar.svg"
          alt=""
          aria-hidden="true"
          className={`h-4 w-4 object-contain opacity-75 transition ${filterClass}`}
        />
        <img
          src="/Profile%20side%20bar.svg"
          alt=""
          aria-hidden="true"
          className={`-ml-2 mt-1 h-4 w-4 object-contain transition ${filterClass}`}
        />
      </span>
    );
  }

  if (type === "pending-svg") {
    return (
      <img
        src="/history%201.svg"
        alt=""
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 object-contain transition ${filterClass}`}
      />
    );
  }

  if (type === "metrics-svg") {
    return (
      <img
        src="/bar-graph%201.svg"
        alt=""
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 object-contain transition ${filterClass}`}
      />
    );
  }

  if (type === "settings-svg") {
    return (
      <img
        src="/settings%201.svg"
        alt=""
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 object-contain transition ${filterClass}`}
      />
    );
  }

  // Admin Roles: silueta de usuario con lápiz de edición a su lado
  return (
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
        d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.862 11.487l1.687-1.688a1.5 1.5 0 112.121 2.122l-3.793 3.792-2.475.354.354-2.475 2.106-2.105z"
      />
    </svg>
  );
}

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

  // El selector Date range solo aplica en vistas analíticas con series de tiempo
  const showDateRangeFilter =
    pathname === "/admin/dashboard" || pathname === "/admin/finance";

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
                    <NavItemIcon type={item.iconType} isActive={isActive} />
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
            {showDateRangeFilter && (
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
            )}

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