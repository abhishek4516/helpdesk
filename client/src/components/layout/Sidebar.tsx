import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronLeft, X, Sparkles } from "lucide-react";
import type { UserRole } from "../../types/auth";
import { Icon, type IconName } from "../ui/Icon";

interface SidebarProps {
  role: UserRole;
  activePage: string;
  onNavigate: (page: string) => void;
}

interface NavItem {
  label: string;
  id: string;
  icon: IconName;
}

const navigationByRole: Record<UserRole, NavItem[]> = {
  master: [
    { label: "Overview",           id: "overview",    icon: "grid" },
    { label: "All Tickets",        id: "tickets",     icon: "ticket" },
    { label: "Ticket Transfers",   id: "transfers",   icon: "forward" },
    { label: "Employees",          id: "employees",   icon: "users" },
    { label: "Departments",        id: "departments", icon: "building" },
  ],
  department_head: [
    { label: "Overview",           id: "overview",    icon: "grid" },
    { label: "Department Tickets", id: "tickets",     icon: "ticket" },
    { label: "Ticket Transfers",   id: "transfers",   icon: "forward" },
  ],
  employee: [
    { label: "Overview",           id: "overview",    icon: "grid" },
    { label: "My Tickets",         id: "tickets",     icon: "ticket" },
    { label: "Ticket Transfers",   id: "transfers",   icon: "forward" },
  ],
};

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)";

function getRoleLabel(role: UserRole) {
  switch (role) {
    case "master":          return "Master Admin";
    case "department_head": return "Department Head";
    default:                return "Employee";
  }
}

const MOBILE_BREAKPOINT = 768;

export default function Sidebar({ role, activePage, onNavigate }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const navigation = navigationByRole[role];

  const asideRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  /* ── External open event (from Topbar hamburger) ── */
  useEffect(() => {
    function openMobileMenu() { setMobileOpen(true); }
    window.addEventListener("helpdesk:open-mobile-sidebar", openMobileMenu);
    return () =>
      window.removeEventListener("helpdesk:open-mobile-sidebar", openMobileMenu);
  }, []);

  /* ── Responsive detection ── */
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

  /* ── Mobile drawer: focus trap + scroll lock + Esc ── */
  useEffect(() => {
    if (!isMobile || !mobileOpen) return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const aside = asideRef.current;
    aside?.removeAttribute("inert");

    const focusTimer = window.setTimeout(
      () => closeButtonRef.current?.focus(),
      0,
    );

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
      if (
        el &&
        window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches
      ) {
        el.setAttribute("inert", "");
      }
      previouslyFocusedRef.current?.focus?.();
    };
  }, [isMobile, mobileOpen, closeMobile]);

  useEffect(() => {
    if (!isMobile && asideRef.current) asideRef.current.removeAttribute("inert");
  }, [isMobile]);

  function navigateTo(page: string) {
    onNavigate(page);
    setMobileOpen(false);
  }

  const asideStates = isMobile
    ? mobileOpen
      ? "translate-x-0"
      : "-translate-x-full"
    : "translate-x-0";

  return (
    <>
      {/* ── Backdrop ── */}
      <AnimatePresence>
        {mobileOpen && isMobile && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeMobile}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] md:hidden"
          />
        )}
      </AnimatePresence>

      {/* ── Aside ── */}
      <aside
        ref={asideRef}
        id="helpdesk-sidebar"
        role={isMobile ? "dialog" : undefined}
        aria-modal={isMobile && mobileOpen ? true : undefined}
        aria-label="Sidebar navigation"
        className={[
          "group/sidebar fixed inset-y-0 left-0 z-50 flex h-dvh max-h-dvh shrink-0 flex-col",
          "border-r border-(--color-border) bg-(--color-surface) text-(--color-text)",
          "w-[min(18rem,85vw)]",
          "transition-[transform,width] duration-300 ease-out",
          "md:sticky md:top-0 md:z-20 md:h-screen md:max-h-screen",
          asideStates,
          collapsed ? "md:w-19" : "md:w-64",
        ].join(" ")}
      >
        {/* ── Brand header ── */}
        <div
          className={[
            "flex h-16 shrink-0 items-center gap-3 border-b border-(--color-border) px-4",
            collapsed ? "md:justify-center md:px-2" : "",
          ].join(" ")}
        >
          <button
            type="button"
            onClick={() => navigateTo("overview")}
            aria-label="Go to Sunic Support overview"
            title={collapsed ? "Sunic Support" : undefined}
            className={[
              "flex min-w-0 items-center gap-3 rounded-xl text-left outline-none",
              focusRing,
              collapsed ? "md:justify-center" : "",
            ].join(" ")}
          >
            {/* Logo mark with gradient + glow */}
            <div className="relative shrink-0">
              <div
                className="absolute inset-0 rounded-xl bg-(--color-accent) opacity-40 blur-lg"
                aria-hidden
              />
              <motion.div
                whileHover={{ scale: 1.05, rotate: -3 }}
                transition={{ type: "spring", stiffness: 400, damping: 20 }}
                className="relative flex size-9 items-center justify-center rounded-xl text-white shadow-(--shadow-accent)"
                style={{
                  background:
                    "linear-gradient(135deg, var(--brand-400), var(--brand-600))",
                }}
                aria-hidden="true"
              >
                <Sparkles size={18} strokeWidth={1.75} />
              </motion.div>
            </div>

            <div className={collapsed ? "md:hidden" : "min-w-0"}>
              <p className="display-heading truncate text-[19px] leading-none text-(--color-text)">
                Sunic
              </p>
              <p className="mt-0.5 truncate text-[10.5px] font-medium uppercase tracking-[0.14em] text-(--color-text-secondary)">
                Support
              </p>
            </div>
          </button>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={closeMobile}
            aria-label="Close navigation menu"
            className={`ml-auto flex size-9 shrink-0 items-center justify-center rounded-lg text-(--color-text-secondary) transition hover:bg-(--color-surface-secondary) hover:text-(--color-text) md:hidden ${focusRing}`}
          >
            <X size={18} strokeWidth={1.75} />
          </button>
        </div>

        {/* ── Nav ── */}
        <nav
          aria-label="Main navigation"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-4"
        >
          <div
            className={[
              "mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-(--color-text-tertiary,var(--color-text-secondary))",
              collapsed ? "md:hidden" : "",
            ].join(" ")}
          >
            Workspace
          </div>

          <ul className="flex flex-col gap-0.5">
            {navigation.map((item) => {
              const isActive = activePage === item.id;

              return (
                <li key={item.id} className="relative">
                  <button
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={[
                      "group relative flex min-h-10 w-full shrink-0 items-center rounded-xl text-left text-sm font-medium",
                      "transition-colors duration-150",
                      focusRing,
                      collapsed ? "md:justify-center md:px-0" : "gap-3 px-3",
                      isActive
                        ? "text-(--color-accent-text)"
                        : "text-(--color-text-secondary) hover:bg-(--color-surface-secondary) hover:text-(--color-text)",
                    ].join(" ")}
                  >
                    {/* Sliding active background */}
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-bg"
                        className="absolute inset-0 rounded-xl bg-(--color-accent-soft)"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 40,
                        }}
                        aria-hidden="true"
                      />
                    )}

                    {/* Sliding left indicator */}
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        className="absolute inset-y-2 left-0 w-0.75 rounded-full bg-(--color-accent)"
                        transition={{
                          type: "spring",
                          stiffness: 500,
                          damping: 40,
                        }}
                        aria-hidden="true"
                      />
                    )}

                    <span className="relative z-10 flex items-center">
                      <Icon
                        name={item.icon}
                        size={19}
                        className={
                          isActive
                            ? "text-(--color-accent)"
                            : "text-current transition-colors group-hover:text-(--color-text)"
                        }
                      />
                    </span>

                    <span
                      className={`relative z-10 truncate ${
                        collapsed ? "md:hidden" : ""
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* ── Footer: role pill ── */}
        <div className="shrink-0 border-t border-(--color-border) p-3">
          <div
            className={[
              "flex items-center gap-2.5 rounded-xl bg-(--color-bg) px-3 py-2.5",
              collapsed ? "md:justify-center md:px-0" : "",
            ].join(" ")}
          >
            <span className="relative flex size-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
            </span>
            <span
              className={`truncate text-[11px] font-medium text-(--color-text-secondary) ${
                collapsed ? "md:hidden" : ""
              }`}
            >
              {getRoleLabel(role)}
            </span>
          </div>
        </div>

        {/* ── Desktop collapse toggle ── */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          aria-controls="helpdesk-sidebar"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={`absolute top-1/2 -right-3 z-30 hidden size-7 -translate-y-1/2 items-center justify-center rounded-full border border-(--color-border) bg-(--color-surface) text-(--color-text-secondary) shadow-(--shadow-sm) transition hover:scale-110 hover:text-(--color-accent) md:flex ${focusRing}`}
        >
          <motion.span
            animate={{ rotate: collapsed ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 25 }}
            className="flex items-center justify-center"
          >
            <ChevronLeft size={14} strokeWidth={2} />
          </motion.span>
        </button>
      </aside>
    </>
  );
}