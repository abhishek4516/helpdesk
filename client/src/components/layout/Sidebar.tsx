import { useCallback, useEffect, useRef, useState } from "react";
import type { UserRole } from "../../types/auth";

interface SidebarProps {
  role: UserRole;
  activePage: string;
  onNavigate: (page: string) => void;
}

const navigationByRole: Record<
  UserRole,
  { label: string; id: string; icon: string }[]
> = {
  master: [
    { label: "Overview", id: "overview", icon: "grid" },
    { label: "All Tickets", id: "tickets", icon: "ticket" },
    { label: "Ticket Transfers", id: "transfers", icon: "forward" },
    { label: "Employees", id: "employees", icon: "users" },
    { label: "Departments", id: "departments", icon: "building" },
  ],
  department_head: [
    { label: "Overview", id: "overview", icon: "grid" },
    { label: "Department Tickets", id: "tickets", icon: "ticket" },
    { label: "Ticket Transfers", id: "transfers", icon: "forward" },
  ],
  employee: [
    { label: "Overview", id: "overview", icon: "grid" },
    { label: "My Tickets", id: "tickets", icon: "ticket" },
    { label: "Ticket Transfers", id: "transfers", icon: "forward" },
  ],
};

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)";

function NavIcon({ name }: { name: string }) {
  const common = {
    className: "size-[19px] shrink-0",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "grid":
      return (
        <svg viewBox="0 0 24 24" {...common}>
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        </svg>
      );

    case "ticket":
      return (
        <svg viewBox="0 0 24 24" {...common}>
          <path d="M4 7.5A2.5 2.5 0 0 0 4 12.5v4A1.5 1.5 0 0 0 5.5 18h13a1.5 1.5 0 0 0 1.5-1.5v-4a2.5 2.5 0 0 1 0-5v-1A1.5 1.5 0 0 0 18.5 5h-13A1.5 1.5 0 0 0 4 6.5z" />
          <path d="M14 8v1m0 3v1m0 3v.5" />
        </svg>
      );

    case "users":
      return (
        <svg viewBox="0 0 24 24" {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="10" cy="7" r="4" />
          <path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );

    case "building":
      return (
        <svg viewBox="0 0 24 24" {...common}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M9 21v-4h6v4M8 7h1m6 0h1M8 11h1m6 0h1" />
        </svg>
      );

    case "forward":
      return (
        <svg viewBox="0 0 24 24" {...common}>
          <path d="M14 5l7 7-7 7" />
          <path d="M21 12H9a6 6 0 0 0-6 6" />
        </svg>
      );

    default:
      return null;
  }
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-5" aria-hidden="true">
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CollapseIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`size-4 transition-transform duration-200 ${
        collapsed ? "rotate-180" : ""
      }`}
      aria-hidden="true"
    >
      <path
        d="m14 6-6 6 6 6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getRoleLabel(role: UserRole) {
  switch (role) {
    case "master":
      return "Master Admin";
    case "department_head":
      return "Department Head";
    default:
      return "Employee";
  }
}

const MOBILE_BREAKPOINT = 768;

export default function Sidebar({
  role,
  activePage,
  onNavigate,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const navigation = navigationByRole[role];

  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  useEffect(() => {
    function openMobileMenu() {
      setMobileOpen(true);
    }

    window.addEventListener("helpdesk:open-mobile-sidebar", openMobileMenu);

    return () => {
      window.removeEventListener(
        "helpdesk:open-mobile-sidebar",
        openMobileMenu,
      );
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const query = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);

    const update = () => {
      setIsMobile(query.matches);
      if (!query.matches) setMobileOpen(false);
    };

    update();
    query.addEventListener("change", update);

    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!isMobile || !mobileOpen) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const aside = asideRef.current;
    aside?.removeAttribute("inert");

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobile();
        return;
      }

      if (event.key !== "Tab" || !aside) return;

      const focusable = aside.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;

      // eslint-disable-next-line react-hooks/exhaustive-deps
      const el = asideRef.current;
      if (el && window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches) {
        el.setAttribute("inert", "");
      }

      previouslyFocusedRef.current?.focus?.();
    };
  }, [isMobile, mobileOpen, closeMobile]);

  useEffect(() => {
    if (!isMobile && asideRef.current) {
      asideRef.current.removeAttribute("inert");
    }
  }, [isMobile]);

  function navigateTo(page: string) {
    onNavigate(page);
    setMobileOpen(false);
  }

  const asideStates = isMobile
    ? mobileOpen
      ? "translate-x-0 shadow-2xl"
      : "-translate-x-full"
    : "translate-x-0";

  return (
    <>
      <div
        aria-hidden="true"
        onClick={closeMobile}
        className={`fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] transition-opacity duration-200 md:hidden ${
          mobileOpen
            ? "visible opacity-100"
            : "invisible pointer-events-none opacity-0"
        }`}
      />

      <aside
        ref={asideRef}
        id="helpdesk-sidebar"
        role={isMobile ? "dialog" : undefined}
        aria-modal={isMobile && mobileOpen ? true : undefined}
        aria-label="Sidebar navigation"
        className={[
          "group/sidebar fixed inset-y-0 left-0 z-50 flex h-dvh max-h-dvh shrink-0 flex-col overflow-visible border-r border-(--color-border) bg-(--color-surface) text-(--color-text)",
          "w-[min(18rem,85vw)]",
          "transition-[transform,width] duration-200 ease-out",
          "md:sticky md:top-0 md:z-20 md:h-screen md:max-h-screen md:shadow-none",
          asideStates,
          collapsed ? "md:w-19" : "md:w-60",
        ].join(" ")}
      >
        <div
          className={[
            "flex h-14 shrink-0 items-center justify-between gap-3 border-b border-(--color-border) px-4",
            collapsed ? "md:justify-center md:px-2" : "",
          ].join(" ")}
        >
          <button
            type="button"
            onClick={() => navigateTo("overview")}
            aria-label="Go to Sunic Support overview"
            title={collapsed ? "Sunic Support — Overview" : undefined}
            className={[
              "flex min-w-0 items-center gap-3 rounded-lg text-left outline-none transition-opacity hover:opacity-90",
              focusRing,
              collapsed ? "md:justify-center" : "",
            ].join(" ")}
          >
            <div
              className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-(--color-accent) text-white shadow-sm ring-1 ring-black/5"
              aria-hidden="true"
            >
              <svg viewBox="0 0 24 24" fill="none" className="size-5">
                <path
                  d="M12 3.5 20 7.5V12.5C20 17 16.6 20 12 21C7.4 20 4 17 4 12.5V7.5L12 3.5Z"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinejoin="round"
                />
                <path
                  d="m8.5 12 2.3 2.3 4.8-5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div className={collapsed ? "md:hidden" : "min-w-0"}>
              <p className="truncate text-sm font-bold tracking-tight">Sunic</p>
              <p className="truncate text-[11px] text-(--color-text-secondary)">
                Support
              </p>
            </div>
          </button>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMobile}
            aria-label="Close navigation menu"
            className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-(--color-text-secondary) transition hover:bg-(--color-surface-secondary) hover:text-(--color-text) md:hidden ${focusRing}`}
          >
            <CloseIcon />
          </button>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-5"
        >
          <div
            className={`mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-(--color-text-secondary) ${
              collapsed ? "md:hidden" : ""
            }`}
          >
            Workspace
          </div>

          <ul className="flex flex-col gap-0.5">
            {navigation.map((item) => {
              const isActive = activePage === item.id;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={[
                      "group relative flex min-h-10 w-full shrink-0 items-center rounded-xl text-left text-sm font-medium transition-colors",
                      focusRing,
                      collapsed ? "md:justify-center md:px-0" : "gap-3 px-3",
                      isActive
                        ? "bg-(--color-accent-soft) text-(--color-accent)"
                        : "text-(--color-text-secondary) hover:bg-(--color-surface-secondary) hover:text-(--color-text)",
                    ].join(" ")}
                  >
                    {isActive && (
                      <span
                        className="absolute top-2 bottom-2 left-0 w-0.75 rounded-full bg-(--color-accent)"
                        aria-hidden="true"
                      />
                    )}

                    <NavIcon name={item.icon} />

                    <span className={`truncate ${collapsed ? "md:hidden" : ""}`}>
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="shrink-0 border-t border-(--color-border) p-3">
          <div
            className={[
              "flex items-center gap-2 rounded-xl bg-(--color-bg) px-3 py-2",
              collapsed ? "md:justify-center md:px-0" : "",
            ].join(" ")}
          >
            <span
              className="size-2 shrink-0 rounded-full bg-(--color-success)"
              aria-hidden="true"
            />
            <span
              className={`truncate text-[11px] font-medium text-(--color-text-secondary) ${
                collapsed ? "md:hidden" : ""
              }`}
            >
              {getRoleLabel(role)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((current) => !current)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          aria-controls="helpdesk-sidebar"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`absolute top-1/2 -right-3 z-30 hidden size-7 -translate-y-1/2 items-center justify-center rounded-full border border-(--color-border) bg-(--color-surface) text-(--color-text-secondary) shadow-sm transition hover:scale-105 hover:text-(--color-text) md:flex ${focusRing}`}
        >
          <CollapseIcon collapsed={collapsed} />
        </button>
      </aside>
    </>
  );
}