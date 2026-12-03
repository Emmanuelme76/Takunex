"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardIcon,
  HistoryIcon,
  HomeIcon,
  MessageIcon,
  SettingsIcon,
  UserIcon,
} from "./icons";

interface NavItem {
  label: string;
  href: string | null; // null = todavía no construida
  Icon: typeof HomeIcon;
}

const ITEMS: NavItem[] = [
  { label: "Home", href: "/provider/dashboard", Icon: HomeIcon },
  { label: "Profile", href: null, Icon: UserIcon },
  { label: "Orders", href: "/provider/orders", Icon: ClipboardIcon },
  { label: "Messages", href: null, Icon: MessageIcon },
  { label: "History", href: null, Icon: HistoryIcon },
  { label: "Settings", href: null, Icon: SettingsIcon },
];

export function Sidebar() {
  const pathname = usePathname();
  const isActive = (href: string | null) => href !== null && pathname.startsWith(href);

  return (
    <>
      {/* Escritorio */}
      <aside className="hidden w-56 shrink-0 flex-col bg-tx-ink md:flex">
        <div className="px-6 py-6">
          <Image
            src="/logo-tx.svg"
            alt="Takunex logo"
            width={72}
            height={36}
            style={{ height: "auto" }}
            priority
          />
        </div>

        <nav aria-label="Provider navigation" className="mt-4 flex flex-col gap-1">
          {ITEMS.map(({ label, href, Icon }) => {
            const base = "flex items-center gap-3 border-l-4 px-6 py-3 text-sm font-medium";
            if (!href) {
              return (
                <span
                  key={label}
                  aria-disabled="true"
                  title="Coming soon"
                  className={`${base} cursor-not-allowed border-transparent text-white/40`}
                >
                  <Icon className="h-5 w-5" />
                  {label}
                </span>
              );
            }
            const active = isActive(href);
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`${base} ${
                  active
                    ? "border-tx-sky bg-tx-navy/50 text-tx-sky"
                    : "border-transparent text-white hover:bg-white/5"
                }`}
              >
                <Icon className="h-5 w-5" />
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Móvil */}
      <nav
        aria-label="Provider navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around bg-tx-ink py-2 md:hidden"
      >
        {ITEMS.map(({ label, href, Icon }) => {
          const active = isActive(href);
          const cls = `flex flex-col items-center gap-0.5 px-2 text-[10px] font-medium ${
            active ? "text-tx-sky" : href ? "text-white" : "text-white/40"
          }`;
          return href ? (
            <Link key={label} href={href} aria-current={active ? "page" : undefined} className={cls}>
              <Icon className="h-5 w-5" />
              {label}
            </Link>
          ) : (
            <span key={label} aria-disabled="true" className={cls}>
              <Icon className="h-5 w-5" />
              {label}
            </span>
          );
        })}
      </nav>
    </>
  );
}