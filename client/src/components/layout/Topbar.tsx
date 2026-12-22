import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Check, ChevronDown } from "lucide-react";
import type { LoggedInUser } from "../../types/auth";
import type { Ticket } from "../../services/ticketService";
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../../services/notificationService";
import type { NotificationItem } from "../../services/notificationService";
// import emptyStateIllustration from "../../assets/empty-state.svg";
import { Icon } from "../ui/Icon";

interface TopbarProps {
  user: LoggedInUser;
  title: string;
  tickets: Ticket[];
  loadingTickets: boolean;
  ticketError: string;
  onSelectTicket: (ticket: Ticket) => void;
  onLogout: () => void;
}

type Theme = "light" | "dark";
type NotificationFilter = "all" | "unread";

const iconButton =
  "flex size-9 shrink-0 items-center justify-center rounded-xl text-(--color-text-secondary) transition-colors hover:bg-(--color-accent-soft) hover:text-(--color-accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)";

const popoverShadow =
  "shadow-[0_20px_60px_-20px_rgba(15,23,42,0.25),0_8px_24px_-8px_rgba(15,23,42,0.12)]";

const popoverSurface = "overflow-hidden rounded-2xl border";

const spring = { type: "spring" as const, stiffness: 400, damping: 30 };

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function getNotificationDateGroup(dateString: string) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "Earlier";

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";
  return "Earlier";
}

function formatTime(dateString: string) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function Topbar({
  user,
  title,
  tickets,
  loadingTickets,
  ticketError,
  onSelectTicket,
  onLogout,
}: TopbarProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return localStorage.getItem("helpdesk-theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [notificationActionLoading, setNotificationActionLoading] =
    useState(false);
  const [notificationFilter, setNotificationFilter] =
    useState<NotificationFilter>("all");

  const searchRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notificationRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fetchingNotificationsRef = useRef(false);
  const clickingNotificationRef = useRef(false);

  const visibleNotifications = useMemo(
    () =>
      notificationFilter === "unread"
        ? notifications.filter((n) => Number(n.is_read) === 0)
        : notifications,
    [notifications, notificationFilter],
  );

  const groupedNotifications = useMemo(() => {
    const groups = new Map<string, NotificationItem[]>();
    visibleNotifications.forEach((n) => {
      const group = getNotificationDateGroup(n.created_at);
      const list = groups.get(group) ?? [];
      list.push(n);
      groups.set(group, list);
    });
    return ["Today", "Yesterday", "Earlier"]
      .filter((g) => groups.has(g))
      .map((g) => ({ title: g, items: groups.get(g) ?? [] }));
  }, [visibleNotifications]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try {
      localStorage.setItem("helpdesk-theme", theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  const initials =
    user.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("") || "?";

  const roleName = user.role.replaceAll("_", " ");
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;

  const results = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return [];
    return tickets
      .filter((t) =>
        [t.ticketCode, t.title, t.description, t.departmentName, t.requesterName]
          .some((v) => v?.toLowerCase().includes(query)),
      )
      .slice(0, 8);
  }, [tickets, search]);

  const loadNotifications = useCallback(async (showLoader = false) => {
    if (fetchingNotificationsRef.current) return;
    fetchingNotificationsRef.current = true;
    if (showLoader) setNotificationLoading(true);

    try {
      const data = await getNotifications();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      setNotificationError("");
    } catch (error) {
      setNotificationError(
        error instanceof Error ? error.message : "Unable to load notifications.",
      );
    } finally {
      fetchingNotificationsRef.current = false;
      if (showLoader) setNotificationLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadNotifications(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications();
    }, 30000);

    const onVis = () => {
      if (document.visibilityState === "visible") void loadNotifications();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadNotifications]);

  useEffect(() => {
    function onPointerDown(e: MouseEvent) {
      const t = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(t)) setSearchOpen(false);
      if (profileRef.current && !profileRef.current.contains(t)) setProfileOpen(false);
      if (notificationRef.current && !notificationRef.current.contains(t))
        setNotificationOpen(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setProfileOpen(false);
        setNotificationOpen(false);
        setMobileSearch(false);
        inputRef.current?.blur();
      }

      const isTyping = ["INPUT", "TEXTAREA"].includes(
        (e.target as HTMLElement)?.tagName ?? "",
      );
      if (isTyping) return;

      const isCmdK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      if (isCmdK || e.key === "/") {
        e.preventDefault();
        setMobileSearch(true);
        setSearchOpen(true);
        requestAnimationFrame(() => inputRef.current?.focus());
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function openMobileSidebar() {
    window.dispatchEvent(new Event("helpdesk:open-mobile-sidebar"));
  }

  function selectTicket(ticket: Ticket) {
    onSelectTicket(ticket);
    setSearch("");
    setSearchOpen(false);
    setMobileSearch(false);
    inputRef.current?.blur();
  }

  function openMobileSearch() {
    setMobileSearch(true);
    setSearchOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function closeMobileSearch() {
    setMobileSearch(false);
    setSearchOpen(false);
    setSearch("");
  }

  function toggleNotifications() {
    const next = !notificationOpen;
    setNotificationOpen(next);
    setProfileOpen(false);
    if (next) void loadNotifications(true);
    else setNotificationError("");
  }

  async function handleNotificationClick(n: NotificationItem) {
    if (clickingNotificationRef.current) return;
    clickingNotificationRef.current = true;

    try {
      if (Number(n.is_read) === 0) {
        await markNotificationRead(n.id);
        setNotifications((cur) =>
          cur.map((item) =>
            item.id === n.id
              ? { ...item, is_read: item.is_read === true ? true : 1 }
              : item,
          ),
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }

      if (n.ticket_id !== null) {
        const ticket = tickets.find((t) => t.id === n.ticket_id);
        if (ticket) {
          onSelectTicket(ticket);
          setNotificationOpen(false);
        } else {
          setNotificationError(
            "This ticket is not loaded yet. Refresh the page and try again.",
          );
        }
      }
    } catch (error) {
      setNotificationError(
        error instanceof Error ? error.message : "Unable to update notification.",
      );
    } finally {
      clickingNotificationRef.current = false;
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || notificationActionLoading) return;
    setNotificationActionLoading(true);
    try {
      await markAllNotificationsRead();
      setNotifications((cur) =>
        cur.map((i) => ({ ...i, is_read: i.is_read === true ? true : 1 })),
      );
      setUnreadCount(0);
      setNotificationError("");
    } catch (error) {
      setNotificationError(
        error instanceof Error ? error.message : "Unable to update notifications.",
      );
    } finally {
      setNotificationActionLoading(false);
    }
  }

  return (
    <header
      className="sticky top-0 z-30 w-full border-b backdrop-blur-xl"
      style={{
        backgroundColor:
          "color-mix(in srgb, var(--color-surface) 85%, transparent)",
        borderColor: "var(--color-border)",
        color: "var(--color-text)",
      }}
    >
      <span role="status" aria-live="polite" className="sr-only">
        {unreadCount > 0
          ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
          : "No unread notifications"}
      </span>

      <div className="flex h-16 items-center gap-2 px-3 sm:gap-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={openMobileSidebar}
          aria-label="Open navigation menu"
          title="Open navigation menu"
          className={`${iconButton} md:hidden ${mobileSearch ? "hidden" : ""}`}
        >
          <Icon name="menu" size={20} />
        </button>

        <div
          className={`flex min-w-0 items-center gap-2.5 ${
            mobileSearch ? "hidden sm:flex" : "flex"
          }`}
        >
          <h1 className="min-w-0 truncate text-[15px] font-semibold tracking-tight sm:text-base">
            {title}
          </h1>
        </div>

        {/* ── Search ── */}
        <div
          ref={searchRef}
          className={`relative ml-auto ${
            mobileSearch ? "flex-1" : "hidden"
          } sm:block sm:w-full sm:max-w-sm lg:max-w-md`}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (results.length > 0) selectTicket(results[0]);
            }}
          >
            <div
              className="group flex h-10 items-center gap-2.5 rounded-xl border px-3 transition focus-within:shadow-sm"
              style={{
                backgroundColor: "var(--color-bg)",
                borderColor: "var(--color-border)",
              }}
            >
              <span className="text-(--color-text-secondary) transition group-focus-within:text-(--color-accent)">
                <Icon name="search" size={16} />
              </span>

              <input
                ref={inputRef}
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Search tickets…"
                aria-label="Search tickets"
                aria-expanded={searchOpen && Boolean(search.trim())}
                className="min-w-0 flex-1 bg-transparent text-base text-(--color-text) outline-none placeholder:text-(--color-text-secondary) sm:text-sm [&::-webkit-search-cancel-button]:hidden"
              />

              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setSearchOpen(true);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="rounded-md p-0.5 text-(--color-text-secondary) transition hover:bg-(--color-surface) hover:text-(--color-text)"
                >
                  <X size={14} />
                </button>
              ) : (
                <kbd
                  className="hidden items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium text-(--color-text-secondary) md:inline-flex"
                  style={{ borderColor: "var(--color-border)" }}
                >
                  <span className="hidden lg:inline">⌘</span>K
                </kbd>
              )}
            </div>
          </form>

          <AnimatePresence>
            {searchOpen && search.trim() && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={spring}
                className={`fixed inset-x-3 top-18 z-50 origin-top sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:left-0 sm:mt-2 ${popoverSurface} ${popoverShadow}`}
                style={{
                  backgroundColor: "var(--color-surface)",
                  borderColor: "var(--color-border)",
                }}
              >
                {loadingTickets ? (
                  <div className="flex items-center gap-3 px-4 py-4 text-sm text-(--color-text-secondary)">
                    <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Loading tickets…
                  </div>
                ) : ticketError ? (
                  <p
                    role="alert"
                    className="px-4 py-4 text-sm text-(--color-danger-text)"
                  >
                    {ticketError}
                  </p>
                ) : results.length === 0 ? (
                  <div className="px-5 py-6 text-center">
                    <p className="text-sm font-medium">No tickets found</p>
                    <p className="mt-1 text-xs text-(--color-text-secondary)">
                      Try another ID, title or keyword.
                    </p>
                  </div>
                ) : (
                  <ul className="max-h-[min(24rem,60vh)] overflow-y-auto p-1.5">
                    {results.map((ticket) => (
                      <li key={ticket.id}>
                        <button
                          type="button"
                          onClick={() => selectTicket(ticket)}
                          className="group flex w-full flex-col gap-1 rounded-xl px-3 py-2.5 text-left transition hover:bg-(--color-accent-soft) focus-visible:bg-(--color-accent-soft) focus-visible:outline-none"
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-medium">
                              {ticket.title}
                            </span>
                            <span className="shrink-0 rounded-md bg-(--color-surface-secondary) px-1.5 py-0.5 text-[10px] font-medium capitalize text-(--color-text-secondary)">
                              {formatStatus(ticket.status)}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 truncate text-xs text-(--color-text-secondary)">
                            <span className="font-semibold text-(--color-accent)">
                              {ticket.ticketCode}
                            </span>
                            <span>·</span>
                            <span className="truncate">
                              {ticket.departmentName || "Unassigned"}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {mobileSearch ? (
          <button
            type="button"
            onClick={closeMobileSearch}
            aria-label="Close search"
            className={`${iconButton} sm:hidden`}
          >
            <X size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={openMobileSearch}
            aria-label="Search tickets"
            className={`${iconButton} ml-auto sm:hidden`}
          >
            <Icon name="search" size={18} />
          </button>
        )}

        <div
          className={`items-center gap-1 ${
            mobileSearch ? "hidden sm:flex" : "flex"
          }`}
        >
          {/* ── Notifications ── */}
          <div ref={notificationRef} className="relative shrink-0">
            <button
              type="button"
              onClick={toggleNotifications}
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount} unread`
                  : "Notifications"
              }
              aria-expanded={notificationOpen}
              aria-haspopup="true"
              title="Notifications"
              className={`${iconButton} relative ${
                notificationOpen
                  ? "bg-(--color-accent-soft) text-(--color-accent)"
                  : ""
              }`}
            >
              <Icon name="bell" size={20} />

              <AnimatePresence>
                {unreadCount > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 20 }}
                    className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-(--color-surface) bg-(--color-accent) px-1 text-[9px] font-bold leading-none text-white shadow-sm"
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>

            <AnimatePresence>
              {notificationOpen && (
                <motion.div
                  role="region"
                  aria-label="Notifications"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={spring}
                  className={`fixed inset-x-3 top-18 z-50 origin-top-right sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-100 ${popoverSurface} ${popoverShadow}`}
                  style={{
                    backgroundColor: "var(--color-surface)",
                    borderColor: "var(--color-border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3">
                    <div>
                      <h2 className="text-sm font-semibold">Notifications</h2>
                      <p className="mt-0.5 text-xs text-(--color-text-secondary)">
                        {unreadCount === 0
                          ? "You're all caught up"
                          : `${unreadCount} unread notification${
                              unreadCount === 1 ? "" : "s"
                            }`}
                      </p>
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        disabled={notificationActionLoading}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-(--color-accent) transition hover:bg-(--color-accent-soft) disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Check size={14} />
                        {notificationActionLoading ? "Updating…" : "Mark all"}
                      </button>
                    )}
                  </div>

                  <div className="px-3 pb-2">
                    <div
                      className="flex rounded-xl p-0.5"
                      style={{ backgroundColor: "var(--color-bg)" }}
                    >
                      <button
                        type="button"
                        onClick={() => setNotificationFilter("all")}
                        aria-pressed={notificationFilter === "all"}
                        className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                          notificationFilter === "all"
                            ? "bg-(--color-surface) text-(--color-text) shadow-sm"
                            : "text-(--color-text-secondary) hover:text-(--color-text)"
                        }`}
                      >
                        All
                        <span className="text-[10px] text-(--color-text-secondary)">
                          {notifications.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNotificationFilter("unread")}
                        aria-pressed={notificationFilter === "unread"}
                        className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                          notificationFilter === "unread"
                            ? "bg-(--color-surface) text-(--color-text) shadow-sm"
                            : "text-(--color-text-secondary) hover:text-(--color-text)"
                        }`}
                      >
                        Unread
                        <span className="text-[10px] text-(--color-text-secondary)">
                          {unreadCount}
                        </span>
                      </button>
                    </div>
                  </div>

                  {notificationError && (
                    <div
                      role="alert"
                      className="mx-3 mb-2 rounded-lg bg-(--color-danger-bg) px-3 py-2 text-xs text-(--color-danger-text)"
                    >
                      {notificationError}
                    </div>
                  )}

                  {notificationLoading ? (
                    <div className="flex min-h-48 items-center justify-center gap-2 px-4 py-10 text-sm text-(--color-text-secondary)">
                      <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                      Loading notifications…
                    </div>
                  ) : visibleNotifications.length === 0 ? (
                    <div className="flex min-h-48 flex-col items-center justify-center px-5 py-8 text-center">
                     <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-(--color-bg) text-(--color-text-tertiary)">
  <Icon name="bell" size={24} />
</div>
                      <p className="text-sm font-medium text-(--color-text)">
                        {notificationFilter === "unread"
                          ? "You're all caught up"
                          : "No notifications yet"}
                      </p>
                      <p className="mt-1 text-xs text-(--color-text-secondary)">
                        {notificationFilter === "unread"
                          ? "You have no unread notifications"
                          : "New updates will appear here"}
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[min(26rem,65vh)] overflow-y-auto px-1.5 pb-1.5">
                      {groupedNotifications.map((group) => (
                        <section key={group.title}>
                          <h3 className="px-3 pt-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-(--color-text-secondary)">
                            {group.title}
                          </h3>
                          <ul className="space-y-0.5">
                            {group.items.map((n) => {
                              const isRead = Number(n.is_read) === 1;
                              return (
                                <li key={n.id}>
                                  <button
                                    type="button"
                                    onClick={() => void handleNotificationClick(n)}
                                    className="group relative flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-(--color-accent-soft) focus-visible:bg-(--color-accent-soft) focus-visible:outline-none"
                                  >
                                    <span
                                      className="mt-1.5 size-1.5 shrink-0 rounded-full bg-(--color-accent) transition"
                                      style={{ opacity: isRead ? 0 : 1 }}
                                      aria-hidden="true"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="flex items-start justify-between gap-2">
                                        <span
                                          className={`truncate text-[13px] ${
                                            isRead
                                              ? "font-medium"
                                              : "font-semibold"
                                          } text-(--color-text)`}
                                        >
                                          {n.title}
                                        </span>
                                        <span className="shrink-0 text-[10px] text-(--color-text-secondary)">
                                          {formatTime(n.created_at)}
                                        </span>
                                      </span>
                                      <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-(--color-text-secondary)">
                                        {n.message}
                                      </span>
                                      {n.ticket_code && (
                                        <span className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-(--color-surface-secondary) px-1.5 py-0.5 text-[10px] font-semibold text-(--color-accent)">
                                          {n.ticket_code}
                                          <Icon name="arrow" size={10} />
                                        </span>
                                      )}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </section>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* ── Theme toggle ── */}
          <motion.button
            type="button"
            onClick={() =>
              setTheme((c) => (c === "light" ? "dark" : "light"))
            }
            aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            aria-pressed={theme === "dark"}
            title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className={iconButton}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={theme}
                initial={{ rotate: -90, opacity: 0 }}
                animate={{ rotate: 0, opacity: 1 }}
                exit={{ rotate: 90, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex items-center justify-center"
              >
                <Icon name={theme === "light" ? "moon" : "sun"} size={20} />
              </motion.span>
            </AnimatePresence>
          </motion.button>

          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            title="Log out"
            className={`${iconButton} hidden hover:bg-(--color-danger-bg) hover:text-(--color-danger-text) sm:flex`}
          >
            <Icon name="logout" size={20} />
          </button>

          {/* ── Profile ── */}
          <div ref={profileRef} className="relative ml-1 shrink-0">
            <motion.button
              type="button"
              onClick={() => {
                setProfileOpen((c) => !c);
                setNotificationOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              aria-label="Open profile menu"
              whileTap={{ scale: 0.96 }}
              className="flex items-center gap-2 rounded-full p-0.5 transition hover:bg-(--color-accent-soft) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent) sm:pr-2.5"
            >
              <span className="relative">
                <span
                  className="flex size-8 items-center justify-center rounded-full text-[11px] font-bold text-white shadow-sm ring-2 ring-(--color-surface)"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--brand-400), var(--brand-600))",
                  }}
                >
                  {initials}
                </span>
                <span
                  className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-(--color-surface) bg-emerald-500"
                  aria-hidden="true"
                />
              </span>

              <span className="hidden max-w-28 truncate text-sm font-medium lg:block">
                {firstName}
              </span>
              <ChevronDown
                size={14}
                className="hidden text-(--color-text-secondary) lg:block"
              />
            </motion.button>

            <AnimatePresence>
              {profileOpen && (
                <motion.div
                  role="menu"
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={spring}
                  className={`absolute top-full right-0 z-50 mt-2 w-[min(17rem,calc(100vw-1.5rem))] origin-top-right ${popoverSurface} ${popoverShadow}`}
                  style={{
                    backgroundColor: "var(--color-surface)",
                    borderColor: "var(--color-border)",
                  }}
                >
                  <div className="flex items-center gap-3 px-4 pt-4 pb-3">
                    <span className="relative">
                      <span
                        className="flex size-11 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm"
                        style={{
                          background:
                            "linear-gradient(135deg, var(--brand-400), var(--brand-600))",
                        }}
                      >
                        {initials}
                      </span>
                      <span
                        className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-(--color-surface) bg-emerald-500"
                        aria-hidden="true"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{user.name}</p>
                      <p className="mt-0.5 truncate text-xs capitalize text-(--color-text-secondary)">
                        {roleName}
                      </p>
                    </div>
                  </div>

                  <dl
                    className="mx-3 mb-3 space-y-2 rounded-xl px-3 py-2.5 text-xs"
                    style={{ backgroundColor: "var(--color-bg)" }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-(--color-text-secondary)">Employee ID</dt>
                      <dd className="truncate font-medium">{user.employeeId}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-(--color-text-secondary)">Department</dt>
                      <dd className="truncate font-medium">
                        {user.departmentName || "Not assigned"}
                      </dd>
                    </div>
                  </dl>

                  <div
                    className="border-t p-1.5"
                    style={{ borderColor: "var(--color-border)" }}
                  >
                    <button
                      type="button"
                      onClick={onLogout}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-(--color-danger-text) transition hover:bg-(--color-danger-bg) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-danger-text)"
                      role="menuitem"
                    >
                      <Icon name="logout" size={20} />
                      Sign out
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}