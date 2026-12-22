import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, animate, MotionConfig } from "motion/react";
import Sidebar from "../components/layout/Sidebar";
import Topbar from "../components/layout/Topbar";
import CreateTicketForm from "../components/tickets/CreateTicketForm";
import { getTickets, type Ticket } from "../services/ticketService";
import {
  getTicketLifecycle,
  type TicketLifecycleEvent,
} from "../services/ticketLifecycleService";
import type { LoggedInUser } from "../types/auth";
import DepartmentsPage from "./DepartmentsPage";
import EmployeesPage from "./EmployeesPage";
import TicketTransfersPage from "./TicketTransfersPage";
import { Icon, type IconName } from "../components/ui/Icon";

interface DashboardPageProps {
  user: LoggedInUser;
  onLogout: () => void;
}

interface AssignableEmployee {
  id: number;
  employeeId: string;
  fullName: string;
  role: "master" |  "employee";
  departmentId: number | null;
  isActive: boolean;
}

type TicketWithAssignment = Ticket & {
  assignedEmployeeId?: number | null;
  assignedEmployeeName?: string | null;
  requesterUserId?: number;
  requesterDepartmentName?: string | null;
};

interface TicketComment {
  id: number;
  comment: string;
  createdAt: string;
  userId: number;
  userName: string;
  userRole: string;
}

interface TicketResolution {
  id: number;
  resolutionComment: string;
  status: string;
  createdAt: string;
  submittedByName: string;
}

type Tone = "indigo" | "sky" | "amber" | "emerald" | "slate";
type SortOrder = "newest" | "oldest";
type QuickFilter = "all" | "mine" | "unassigned" | "review";
type ActionKey = "assign" | "comment" | "resolution" | "review" | null;

const pageTitles: Record<string, string> = {
  overview: "Overview",
  tickets: "Tickets",
  transfers: "Ticket Transfers",
  employees: "Employees",
  departments: "Departments",
};

const toneStyles: Record<
  Tone,
  { bg: string; text: string; soft: string; stroke: string; dot: string; badge: string }
> = {
  indigo: {
    bg: "bg-indigo-600",
    text: "text-indigo-600",
    soft: "bg-indigo-500/10 text-indigo-500",
    stroke: "stroke-indigo-500",
    dot: "bg-indigo-500",
    badge: "bg-(--color-accent-soft) text-(--color-accent-text)",
  },
  sky: {
    bg: "bg-sky-500",
    text: "text-sky-600",
    soft: "bg-sky-500/10 text-sky-500",
    stroke: "stroke-sky-500",
    dot: "bg-sky-500",
    badge: "bg-sky-500/10 text-sky-700",
  },
  amber: {
    bg: "bg-amber-500",
    text: "text-amber-600",
    soft: "bg-amber-500/10 text-amber-500",
    stroke: "stroke-amber-500",
    dot: "bg-amber-500",
    badge: "bg-(--color-warning-bg) text-(--color-warning-text)",
  },
  emerald: {
    bg: "bg-emerald-500",
    text: "text-emerald-600",
    soft: "bg-emerald-500/10 text-emerald-500",
    stroke: "stroke-emerald-500",
    dot: "bg-emerald-500",
    badge: "bg-(--color-success-bg) text-(--color-success-text)",
  },
  slate: {
    bg: "bg-slate-500",
    text: "text-slate-600",
    soft: "bg-slate-500/10 text-slate-500",
    stroke: "stroke-slate-500",
    dot: "bg-slate-500",
    badge: "bg-(--color-surface-secondary) text-(--color-text-secondary)",
  },
};

const statusGroups = [
  { key: "new", title: "New", tone: "indigo" as Tone, statuses: ["open"] },
  {
    key: "open",
    title: "Open",
    tone: "sky" as Tone,
    statuses: [
      "assigned",
      "in_progress",
      "reopened",
      "forwarding_requested",
      "transfer_pending",
      "approved",
      "rejected",
    ],
  },
  {
    key: "resolved",
    title: "Resolved",
    tone: "amber" as Tone,
    statuses: [
      "pending_approval",
      "resolution_submitted",
      "resolution_pending",
      "resolved",
    ],
  },
  { key: "closed", title: "Closed", tone: "emerald" as Tone, statuses: ["closed"] },
];

const statusOptions = [
  { value: "all", label: "All tickets" },
  ...statusGroups.map((group) => ({ value: group.key, label: group.title })),
];

const assignableStatuses = ["open", "assigned", "in_progress", "reopened"];

function toneForStatus(status: string): Tone {
  return (
    statusGroups.find((group) => group.statuses.includes(status))?.tone ??
    "slate"
  );
}

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)";

const primaryButton = `inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-(--color-accent) px-5 text-sm font-semibold text-white shadow-[var(--shadow-sm)] transition-all hover:-translate-y-0.5 hover:bg-(--color-accent-hover) hover:shadow-[var(--shadow-md)] active:scale-95 disabled:pointer-events-none disabled:opacity-50 ${focusRing}`;

const secondaryButton = `inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-(--color-border) bg-(--color-surface) px-5 text-sm font-medium text-(--color-text) shadow-[var(--shadow-xs)] transition-all hover:-translate-y-0.5 hover:bg-(--color-surface-secondary) hover:shadow-[var(--shadow-sm)] active:scale-95 disabled:pointer-events-none disabled:opacity-50 ${focusRing}`;

const linkButton = `rounded text-sm font-medium text-(--color-accent) transition hover:text-(--color-accent-hover) ${focusRing}`;

const compactSelectClass =
  "h-9 rounded-xl border border-(--color-border) bg-(--color-surface) px-2.5 text-base text-(--color-text) outline-none focus:border-(--color-accent) sm:text-xs shadow-[var(--shadow-xs)]";

const textareaClass =
  "w-full rounded-xl border border-(--color-border) bg-(--color-surface) p-3 text-base text-(--color-text) outline-none transition placeholder:text-(--color-text-secondary) focus:border-(--color-accent) disabled:opacity-60 sm:text-sm shadow-[var(--shadow-xs)]";

const cardClass =
  "rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-[var(--shadow-sm)] overflow-hidden";

const chipClass =
  "flex size-9 shrink-0 items-center justify-center rounded-xl bg-(--color-accent-soft) text-(--color-accent)";

const avatarColors = [
  "bg-indigo-500",
  "bg-sky-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-rose-500",
  "bg-violet-500",
];

const eventKindStyles: Record<string, { icon: IconName; tint: string }> = {
  assign: { icon: "user", tint: "text-indigo-500" },
  transfer: { icon: "transfer", tint: "text-sky-500" },
  resolution: { icon: "checkCircle", tint: "text-emerald-500" },
  review: { icon: "back", tint: "text-amber-500" },
  create: { icon: "plus", tint: "text-indigo-500" },
  status: { icon: "trend", tint: "text-slate-500" },
  activity: { icon: "activity", tint: "text-slate-500" },
};

function formatDate(date: string) {
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) return "Date unavailable";
  return parsedDate.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: unknown, fallback = "Time unavailable") {
  if (value == null || value === "") return fallback;
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function timeAgo(value: unknown, fallback = "Unknown") {
  if (value == null || value === "") return fallback;
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return fallback;
  const diff = Date.now() - parsed.getTime();
  const abs = Math.abs(diff);
  const mins = Math.floor(abs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function avatarColor(name: string) {
  let sum = 0;
  for (const char of name) sum += char.charCodeAt(0);
  return avatarColors[sum % avatarColors.length];
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function readLifecycleEvent(event: TicketLifecycleEvent, index: number) {
  const record = event as unknown as Record<string, unknown>;
  const rawType = String(record.eventType ?? record.event_type ?? record.type ?? record.action ?? "activity");
  const heading = String(record.title ?? record.eventTitle ?? record.event_title ?? rawType.replaceAll("_", " "));
  const isAssignment = /assign/i.test(`${rawType} ${heading}`);
  const assignedEmployeeName = record.toEmployeeName ?? record.to_employee_name ?? record.assignedEmployeeName ?? record.assigned_employee_name;
  const rawDescription = record.description ?? record.details ?? record.message;
  const description = isAssignment
    ? `Assigned to ${assignedEmployeeName ? String(assignedEmployeeName) : "Employee name unavailable"}`
    : rawDescription;
  const actor = record.actorName ?? record.actor_name ?? record.performedBy ?? record.performed_by ?? record.userName ?? record.user_name;
  const timestamp = record.createdAt ?? record.created_at ?? record.eventAt ?? record.event_at ?? record.timestamp;

  const combined = `${rawType} ${heading}`.toLowerCase();
  let kind = "activity";
  if (/assign/.test(combined)) kind = "assign";
  else if (/transfer|forward/.test(combined)) kind = "transfer";
  else if (/resolv|approv/.test(combined)) kind = "resolution";
  else if (/reject/.test(combined)) kind = "review";
  else if (/creat|new/.test(combined)) kind = "create";
  else if (/status|progress|open|close/.test(combined)) kind = "status";

  return {
    key: String(record.id ?? record.eventId ?? record.event_id ?? `${rawType}-${index}`),
    heading,
    description: description == null ? "" : String(description).trim(),
    actor: actor == null ? "" : String(actor).trim(),
    dateLabel: formatDateTime(timestamp),
    timestamp,
    kind,
  };
}

function Spinner() {
  return <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

function LoadingRow({ children, className = "py-8" }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={`flex items-center gap-3 text-sm text-(--color-text-secondary) ${className}`}>
      <Spinner />
      {children}
    </div>
  );
}

function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  const label = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      title={name || "Unknown"}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white shadow-sm ring-2 ring-(--color-surface) ${
        large ? "size-9 text-xs" : "size-7 text-[11px]"
      } ${avatarColor(name)}`}
    >
      {label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const tone = toneForStatus(status);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize ${toneStyles[tone].badge}`}>
      <span className={`size-1.5 rounded-full ${toneStyles[tone].dot}`} />
      {formatStatus(status)}
    </span>
  );
}

function ColumnHeader({ title, count, tone, onAdd }: { title: string; count: number; tone: Tone; onAdd?: () => void }) {
  const styles = toneStyles[tone];
  return (
    <div className={`sticky top-0 z-10 flex items-center gap-2 rounded-xl px-3 py-2 text-white ${styles.bg} shadow-sm`}>
      <span className={`flex size-6 items-center justify-center rounded-lg bg-white/20 text-xs font-bold`}>
        {count}
      </span>
      <h3 className="flex-1 text-sm font-semibold">{title}</h3>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          aria-label="Create a ticket"
          className="flex size-7 items-center justify-center rounded-lg bg-white/10 transition hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
        >
          <Icon name="plus" size={14} />
        </button>
      )}
    </div>
  );
}

function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 className="display-heading truncate text-3xl text-(--color-text)">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-(--color-text-secondary)">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

function Notice({ tone, children }: { tone: "success" | "error"; children: React.ReactNode }) {
  const isSuccess = tone === "success";
  return (
    <div
      role={isSuccess ? "status" : "alert"}
      className="rounded-xl border border-(--color-border) px-4 py-3 text-sm shadow-sm"
      style={{
        backgroundColor: isSuccess ? "var(--color-success-bg)" : "var(--color-danger-bg)",
        color: isSuccess ? "var(--color-success-text)" : "var(--color-danger-text)",
      }}
    >
      {children}
    </div>
  );
}

function EmptyState({ title, message, action }: { title: string; message: string; action?: React.ReactNode }) {
  return (
    <div className="px-4 py-16 text-center">
      <h3 className="text-base font-semibold text-(--color-text)">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-(--color-text-secondary)">{message}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

function CardHeader({ title, subtitle, icon, action }: { title: string; subtitle?: string; icon?: IconName; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-(--color-border) px-5 py-4">
      <div className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className={chipClass}>
            <Icon name={icon} size={18} />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-(--color-text)">{title}</h3>
          {subtitle && <p className="mt-0.5 truncate text-xs text-(--color-text-secondary)">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function AnimatedNumber({ value }: { value: number }) {
  const mv = useMotionValue(value);
  const spring = useSpring(mv, { stiffness: 100, damping: 20 });
  const rounded = useTransform(spring, (v) => Math.round(v).toLocaleString());
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    animate(mv, value, { duration: 0.8, ease: [0.16, 1, 0.3, 1] });
  }, [value, mv]);

  return <motion.span>{rounded}</motion.span>;
}

function TicketRow({ ticket, showRequester, onClick }: { ticket: Ticket; showRequester: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View ticket ${ticket.ticketCode}: ${ticket.title}`}
      className="flex w-full min-w-0 items-center gap-3 border-b border-(--color-border) px-4 py-4 text-left transition-colors last:border-b-0 hover:bg-(--color-surface-secondary) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--color-accent) sm:px-5"
    >
      <Avatar name={ticket.requesterName || ""} large />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-(--color-text)" title={ticket.title}>
          {ticket.title}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-text-secondary)">
          <span className="font-medium text-(--color-accent)">{ticket.ticketCode}</span>
          <span>{ticket.departmentName || "Unassigned"}</span>
          {showRequester && <span>{ticket.requesterName || "Requester unavailable"}</span>}
          <span title={formatDate(ticket.createdAt)}>{timeAgo(ticket.createdAt)}</span>
        </p>
      </div>
      <StatusBadge status={ticket.status} />
      <span className="hidden text-(--color-text-secondary) sm:block">
        <Icon name="chevron" size={16} />
      </span>
    </button>
  );
}

function KanbanSkeleton() {
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-4 sm:mx-0 sm:px-0">
      <div className="flex snap-x snap-mandatory items-start gap-4 lg:grid lg:snap-none lg:grid-cols-4">
        {statusGroups.map((column) => (
          <section key={column.key} className="flex w-[78vw] max-w-xs min-w-0 shrink-0 snap-start flex-col space-y-3 lg:w-auto lg:max-w-none">
            <div className={`flex items-center gap-2 rounded-xl px-3 py-2 text-white ${toneStyles[column.tone].bg} opacity-60`}>
              <span className="flex size-6 items-center justify-center rounded-lg bg-white/20 text-xs font-bold">—</span>
              <h3 className="flex-1 text-sm font-semibold">{column.title}</h3>
            </div>
            <div className="space-y-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="animate-pulse rounded-2xl border border-(--color-border) bg-(--color-surface) p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-16 rounded bg-(--color-surface-secondary)" />
                    <div className="h-3 w-10 rounded bg-(--color-surface-secondary)" />
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="h-3.5 w-full rounded bg-(--color-surface-secondary)" />
                    <div className="h-3.5 w-2/3 rounded bg-(--color-surface-secondary)" />
                  </div>
                  <div className="mt-4 flex items-center gap-2">
                    <div className="size-7 rounded-full bg-(--color-surface-secondary)" />
                    <div className="h-3 w-20 rounded bg-(--color-surface-secondary)" />
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading activity">
      {[1, 2, 3].map((item) => (
        <div key={item} className="flex animate-pulse gap-4">
          <div className="size-7 shrink-0 rounded-full bg-(--color-surface-secondary)" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="h-3.5 w-32 rounded bg-(--color-surface-secondary)" />
              <div className="h-3 w-16 rounded bg-(--color-surface-secondary)" />
            </div>
            <div className="h-3 w-full rounded bg-(--color-surface-secondary)" />
            <div className="h-3 w-3/4 rounded bg-(--color-surface-secondary)" />
          </div>
        </div>
      ))}
    </div>
  );
}

function KanbanBoard({ tickets, showRequester, onOpen, onCreate }: { tickets: Ticket[]; showRequester: boolean; onOpen: (ticket: Ticket) => void; onCreate: () => void }) {
  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-4 sm:mx-0 sm:px-0">
      <div className="flex snap-x snap-mandatory items-start gap-4 lg:grid lg:snap-none lg:grid-cols-4">
        {statusGroups.map((column) => {
          const columnTickets = tickets.filter((ticket) => column.statuses.includes(ticket.status));
          return (
            <section key={column.key} aria-label={`${column.title} tickets`} className="flex w-[78vw] max-w-xs min-w-0 shrink-0 snap-start flex-col space-y-3 lg:w-auto lg:max-w-none">
              <ColumnHeader title={column.title} count={columnTickets.length} tone={column.tone} onAdd={column.key === "new" ? onCreate : undefined} />
              <div className="space-y-3">
                <AnimatePresence>
                  {columnTickets.map((ticket) => (
                    <motion.button
                      key={ticket.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      whileHover={{ y: -3, boxShadow: "var(--shadow-md)" }}
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                      onClick={() => onOpen(ticket)}
                      className={`block w-full rounded-2xl border border-(--color-border) bg-(--color-surface) p-4 text-left shadow-(--shadow-xs) ${focusRing}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={ticket.status} />
                        <span className="shrink-0 text-[11px] text-(--color-text-secondary)" title={formatDate(ticket.createdAt)}>{timeAgo(ticket.createdAt)}</span>
                      </div>
                      <p className="mt-3 line-clamp-2 text-sm leading-5 font-semibold text-(--color-text)">{ticket.title}</p>
                      {ticket.description && <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-(--color-text-secondary)">{ticket.description}</p>}
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <Avatar name={ticket.requesterName || ""} />
                          {showRequester && <span className="truncate text-xs text-(--color-text-secondary)">{ticket.requesterName || "Unavailable"}</span>}
                        </div>
                        <span className="max-w-32 shrink-0 truncate text-xs text-(--color-text-secondary)">{ticket.departmentName || "Unassigned"}</span>
                      </div>
                    </motion.button>
                  ))}
                </AnimatePresence>
                {columnTickets.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-(--color-border) px-3 py-8 text-center text-xs text-(--color-text-secondary)">No tickets</p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function DetailRow({ label, icon, children }: { label: string; icon: IconName; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 py-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-(--color-bg) text-(--color-accent)">
        <Icon name={icon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-(--color-text-secondary)">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold wrap-break-word text-(--color-text)">{children}</dd>
      </div>
    </div>
  );
}

export default function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const [activePage, setActivePage] = useState("overview");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [ticketError, setTicketError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [ticketOpenedFrom, setTicketOpenedFrom] = useState<string | null>(null);
  const [transferTicketId, setTransferTicketId] = useState<number | null>(null);
  const [lifecycleEvents, setLifecycleEvents] = useState<TicketLifecycleEvent[]>([]);
  const [loadingLifecycle, setLoadingLifecycle] = useState(false);
  const [, setLifecycleError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");
  const [ticketView, setTicketView] = useState<"list" | "kanban">("kanban");

  const [assignableEmployees, setAssignableEmployees] = useState<AssignableEmployee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [assignmentEmployeeId, setAssignmentEmployeeId] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [activeAction, setActiveAction] = useState<ActionKey>(null);

  const [ticketComments, setTicketComments] = useState<TicketComment[]>([]);
  const [pendingResolution, setPendingResolution] = useState<TicketResolution | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [resolutionDraft, setResolutionDraft] = useState("");
  const [reviewDraft, setReviewDraft] = useState("");
  const [loadingWorkflow, setLoadingWorkflow] = useState(false);
  const [workflowError, setWorkflowError] = useState("");

  const savingWorkflow = activeAction !== null;
  const canManageAssignments = user.role === "master" || user.role === "department_head";

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true);
    setTicketError("");
    try {
      const data = await getTickets();
      setTickets(data);
      setHasLoadedOnce(true);
    } catch (error) {
      setTicketError(error instanceof Error ? error.message : "Unable to load tickets.");
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  const loadTicketLifecycle = useCallback(async (ticketId: number) => {
    setLoadingLifecycle(true);
    setLifecycleError("");
    setLifecycleEvents([]);
    try {
      const data = await getTicketLifecycle(ticketId);
      setLifecycleEvents(data.events);
    } catch (error) {
      setLifecycleError(error instanceof Error ? error.message : "Unable to load ticket lifecycle.");
    } finally {
      setLoadingLifecycle(false);
    }
  }, []);

  async function loadTicketWorkflow(ticketId: number) {
    setLoadingWorkflow(true);
    setWorkflowError("");
    try {
      const [commentsResponse, resolutionResponse] = await Promise.all([
        fetch(`http://localhost:5000/api/tickets/${ticketId}/comments`, { credentials: "include" }),
        fetch(`http://localhost:5000/api/tickets/${ticketId}/resolution`, { credentials: "include" }),
      ]);
      const commentsData = await commentsResponse.json();
      const resolutionData = await resolutionResponse.json();
      if (!commentsResponse.ok || !commentsData.success) throw new Error(commentsData.message || "Unable to load comments.");
      if (!resolutionResponse.ok || !resolutionData.success) throw new Error(resolutionData.message || "Unable to load resolution.");
      setTicketComments(commentsData.comments || []);
      setPendingResolution(resolutionData.resolution || null);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : "Unable to load ticket activity.");
    } finally {
      setLoadingWorkflow(false);
    }
  }

  const loadAssignableEmployees = useCallback(async () => {
    if (user.role !== "master" && user.role !== "department_head") return;
    setLoadingEmployees(true);
    setAssignmentError("");
    try {
      const response = await fetch("http://localhost:5000/api/employees/assignable", { credentials: "include" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to load employees.");
      const rawEmployees = Array.isArray(data.employees) ? data.employees : [];
      const normalizedEmployees: AssignableEmployee[] = rawEmployees.map((raw: Record<string, unknown>) => ({
        id: Number(raw.id),
        employeeId: String(raw.employeeId ?? raw.employee_id ?? ""),
        fullName: String(raw.fullName ?? raw.full_name ?? raw.name ?? ""),
        role: String(raw.role ?? "employee") as AssignableEmployee["role"],
        departmentId: raw.departmentId == null && raw.department_id == null ? null : Number(raw.departmentId ?? raw.department_id),
        isActive: raw.isActive === true || raw.isActive === 1 || raw.isActive === "1" || raw.is_active === true || raw.is_active === 1 || raw.is_active === "1",
      }));
      setAssignableEmployees(normalizedEmployees.filter((e) => Number.isSafeInteger(e.id) && e.id > 0 && e.isActive && e.role !== "master"));
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Unable to load employees.");
    } finally {
      setLoadingEmployees(false);
    }
  }, [user.role]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTickets();
    if (user.role === "master" || user.role === "department_head") {
      void loadAssignableEmployees();
    }
  }, [loadTickets, loadAssignableEmployees, user.role]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = setTimeout(() => setSuccessMessage(""), 4000);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const departmentStats = useMemo(() => {
    const map = new Map<string, { name: string; total: number; open: number; resolved: number }>();
    const activeStatuses = [...(statusGroups.find((g) => g.key === "new")?.statuses || []), ...(statusGroups.find((g) => g.key === "open")?.statuses || [])];
    const resolvedStatuses = statusGroups.find((g) => g.key === "resolved")?.statuses || [];
    tickets.forEach((ticket) => {
      const dept = ticket.departmentName || "Unassigned";
      if (!map.has(dept)) map.set(dept, { name: dept, total: 0, open: 0, resolved: 0 });
      const stat = map.get(dept)!;
      stat.total += 1;
      if (activeStatuses.includes(ticket.status)) stat.open += 1;
      if (resolvedStatuses.includes(ticket.status)) stat.resolved += 1;
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [tickets]);

  const uniqueDepartments = useMemo(() => Array.from(new Set(tickets.map((t) => t.departmentName || "Unassigned"))).sort(), [tickets]);

  const attentionCounts = useMemo(() => {
    const pendingReview = tickets.filter((t) => {
      const wa = t as TicketWithAssignment;
      return t.status === "resolution_pending" && wa.requesterUserId === user.id;
    }).length;
    const unassigned = tickets.filter((t) => {
      const wa = t as TicketWithAssignment;
      return wa.assignedEmployeeId == null && ["open", "assigned", "in_progress", "reopened"].includes(t.status);
    }).length;
    const myActive = tickets.filter((t) => {
      const wa = t as TicketWithAssignment;
      return wa.assignedEmployeeId === user.id && !["closed", "resolved", "pending_approval", "resolution_submitted", "resolution_pending"].includes(t.status);
    }).length;
    return { pendingReview, unassigned, myActive };
  }, [tickets, user.id]);

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const activeGroup = statusGroups.find((group) => group.key === statusFilter);
    const matches = tickets.filter((ticket) => {
      const matchesSearch = !query || [ticket.ticketCode, ticket.title, ticket.description, ticket.departmentName, ticket.requesterName].some((value) => value?.toLowerCase().includes(query));
      const matchesStatus = statusFilter === "all" || Boolean(activeGroup?.statuses.includes(ticket.status));
      const matchesDepartment = departmentFilter === "all" || (ticket.departmentName || "Unassigned") === departmentFilter;
      const wa = ticket as TicketWithAssignment;
      const matchesQuick =
        quickFilter === "all" ||
        (quickFilter === "mine" && wa.assignedEmployeeId === user.id) ||
        (quickFilter === "unassigned" && wa.assignedEmployeeId == null) ||
        (quickFilter === "review" && wa.requesterUserId === user.id && ticket.status === "resolution_pending");
      return matchesSearch && matchesStatus && matchesDepartment && matchesQuick;
    });
    const time = (ticket: Ticket) => {
      const value = new Date(ticket.createdAt).getTime();
      return Number.isNaN(value) ? 0 : value;
    };
    return [...matches].sort((a, b) => sortOrder === "newest" ? time(b) - time(a) : time(a) - time(b));
  }, [tickets, searchQuery, statusFilter, sortOrder, departmentFilter, quickFilter, user.id]);

  const hasFilters = Boolean(searchQuery.trim()) || statusFilter !== "all" || departmentFilter !== "all" || quickFilter !== "all";
  const showRequester = user.role !== "employee";

  function clearAllFilters() {
    setSearchQuery("");
    setStatusFilter("all");
    setDepartmentFilter("all");
    setQuickFilter("all");
  }

  function openTicketsWithFilter(filterKey: string) {
    setStatusFilter(filterKey);
    setDepartmentFilter("all");
    setSearchQuery("");
    setQuickFilter("all");
    setSelectedTicket(null);
    setShowCreateForm(false);
    setActivePage("tickets");
    setTicketView("list");
  }

  function startCreateTicket() {
    setSuccessMessage("");
    setSelectedTicket(null);
    setActivePage("tickets");
    setShowCreateForm(true);
  }

  function openTickets() {
    setShowCreateForm(false);
    setSelectedTicket(null);
    setSuccessMessage("");
    setActivePage("tickets");
  }

  function openTicketDetails(ticket: Ticket) {
    setShowCreateForm(false);
    setSuccessMessage("");
    setAssignmentError("");
    setWorkflowError("");
    setTicketComments([]);
    setPendingResolution(null);
    const assignedId = (ticket as TicketWithAssignment).assignedEmployeeId;
    setAssignmentEmployeeId(assignedId ? String(assignedId) : "");
    setSelectedTicket(ticket);
    if (activePage !== "tickets") {
      setTicketOpenedFrom(activePage);
    }
    void loadTicketLifecycle(ticket.id);
    void loadTicketWorkflow(ticket.id);
    setCommentDraft("");
    setResolutionDraft("");
    setReviewDraft("");
    setActivePage("tickets");
  }

  function handleBackToList() {
    setSelectedTicket(null);
    if (ticketOpenedFrom) {
      setActivePage(ticketOpenedFrom);
      setTicketOpenedFrom(null);
    }
  }

  function handleTicketCreated() {
    setShowCreateForm(false);
    setSuccessMessage("Ticket created successfully.");
    setActivePage("tickets");
    void loadTickets();
  }

  async function handleAssignTicket() {
    if (!selectedTicket || !assignmentEmployeeId) {
      setAssignmentError("Choose an employee before assigning this ticket.");
      return;
    }
    setActiveAction("assign");
    setAssignmentError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`http://localhost:5000/api/tickets/${selectedTicket.id}/assign`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: Number(assignmentEmployeeId) }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to assign this ticket.");
      setSuccessMessage("Ticket assigned successfully.");
      await loadTickets();
      setSelectedTicket((current) => {
        if (!current) return current;
        return { ...current, assignedEmployeeId: Number(assignmentEmployeeId) } as Ticket;
      });
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Unable to assign this ticket.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleWorkflowAction(
    endpoint: string,
    method: "POST" | "PATCH",
    body: Record<string, unknown>,
    successText: string,
    actionKey: Exclude<ActionKey, null | "assign">,
  ) {
    if (!selectedTicket) return;
    setActiveAction(actionKey);
    setWorkflowError("");
    setSuccessMessage("");
    try {
      const response = await fetch(`http://localhost:5000/api/tickets/${selectedTicket.id}${endpoint}`, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to update this ticket.");
      setSuccessMessage(successText);

      if (endpoint === "/comments") setCommentDraft("");
      if (endpoint === "/resolution") {
        setResolutionDraft("");
        setSelectedTicket((current) => current ? { ...current, status: "resolution_pending" } : current);
      }
      if (endpoint.includes("/review")) {
        const nextStatus = body.decision === "approved" ? "closed" : "open";
        setSelectedTicket((current) =>
          current ? { ...current, status: nextStatus, assignedEmployeeId: body.decision === "rejected" ? null : (current as TicketWithAssignment).assignedEmployeeId } : current
        );
        setReviewDraft("");
      }
      await Promise.all([loadTicketWorkflow(selectedTicket.id), loadTicketLifecycle(selectedTicket.id), loadTickets()]);
    } catch (error) {
      setWorkflowError(error instanceof Error ? error.message : "Unable to update this ticket.");
    } finally {
      setActiveAction(null);
    }
  }

  async function handleRejectResolution() {
    if (!pendingResolution) return;
    if (!window.confirm("Reject this resolution? The ticket will be reopened.")) return;
    await handleWorkflowAction(
      `/resolution/${pendingResolution.id}/review`,
      "PATCH",
      { decision: "rejected", reviewComment: reviewDraft.trim() || null },
      "Resolution rejected.",
      "review",
    );
  }

  function renderTicketList(items: Ticket[]) {
    if (loadingTickets && !hasLoadedOnce) {
      if (ticketView === "kanban") return <KanbanSkeleton />;
      return <LoadingRow className={`justify-center px-4 py-16 ${cardClass}`}>Loading tickets…</LoadingRow>;
    }
    if (ticketError) {
      return (
        <div className={`space-y-3 p-6 ${cardClass}`}>
          <p role="alert" className="text-sm text-(--color-danger-text)">{ticketError}</p>
          <button type="button" onClick={() => void loadTickets()} className={secondaryButton}>Try again</button>
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <div className={cardClass}>
          {hasFilters ? (
            <EmptyState
              title="No matching tickets"
              message="Try a different search or change the filters."
              action={
                <button type="button" onClick={clearAllFilters} className={secondaryButton}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              title="No tickets yet"
              message="Support requests will show up here once they are created."
              action={<button type="button" onClick={startCreateTicket} className={primaryButton}>Create a ticket</button>}
            />
          )}
        </div>
      );
    }
    if (ticketView === "kanban") {
      return <KanbanBoard tickets={items} showRequester={showRequester} onOpen={openTicketDetails} onCreate={startCreateTicket} />;
    }
    return (
      <div className={`overflow-hidden ${cardClass}`}>
        {items.map((ticket) => (
          <TicketRow key={ticket.id} ticket={ticket} showRequester={showRequester} onClick={() => openTicketDetails(ticket)} />
        ))}
      </div>
    );
  }

  function renderTicketDetail(ticket: Ticket) {
    const assignedId = (ticket as TicketWithAssignment).assignedEmployeeId;
    const assignedEmployee = assignableEmployees.find((e) => e.id === assignedId);
    const assignedName = (ticket as TicketWithAssignment).assignedEmployeeName;
    const assignedLabel = assignedName
      ? assignedName
      : assignedEmployee
      ? `${assignedEmployee.fullName} (${assignedEmployee.employeeId})`
      : assignedId
      ? assignedId === user.id ? "You" : `Employee #${assignedId}`
      : "Not assigned";

    const canTransfer = user.role === "master" || (user.role === "employee" && assignedId === user.id);
    const canAssign = canManageAssignments && assignableStatuses.includes(ticket.status);
    const workflowTicket = ticket as TicketWithAssignment;
    const isAssignedEmployee = user.role === "employee" && assignedId === user.id;
    const isRequester = workflowTicket.requesterUserId === user.id;

    const canComment = !["closed", "transfer_pending", "resolution_pending"].includes(ticket.status);
    const canSubmitResolution = isAssignedEmployee && ["assigned", "in_progress"].includes(ticket.status);
    const canReviewResolution = isRequester && ticket.status === "resolution_pending" && pendingResolution?.status === "pending";

    const assignBusy = activeAction === "assign";
    const commentBusy = activeAction === "comment";
    const resolutionBusy = activeAction === "resolution";
    const reviewBusy = activeAction === "review";
    const assignButtonText = assignBusy ? (assignedId ? "Reassigning…" : "Assigning…") : assignedId ? "Reassign" : "Assign";

    const combinedFeed = [
      ...lifecycleEvents.map((e, i) => {
        const item = readLifecycleEvent(e, i);
        const record = e as unknown as Record<string, unknown>;
        const dateStr = String(record.createdAt || record.created_at || record.eventAt || record.event_at || record.timestamp || "");
        return { type: "event" as const, date: new Date(dateStr).getTime() || 0, data: item };
      }),
      ...ticketComments.map((c) => ({ type: "comment" as const, date: new Date(c.createdAt).getTime() || 0, data: c })),
    ].sort((a, b) => a.date - b.date);

    const backLabel = ticketOpenedFrom && ticketOpenedFrom !== "tickets"
      ? `Back to ${pageTitles[ticketOpenedFrom] ?? "tickets"}`
      : "Back to tickets";

    return (
      <div className="space-y-4 pb-12">
        <button type="button" onClick={handleBackToList} className={`${linkButton} inline-flex items-center gap-2 py-1`}>
          <Icon name="back" size={16} /> {backLabel}
        </button>

        {successMessage && <Notice tone="success">{successMessage}</Notice>}

        <section className="relative overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-sm)">
          <div className="absolute inset-x-0 top-0 h-1 bg-linear-to-r from-(--brand-400) to-(--brand-600)" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyText(ticket.ticketCode);
                    if (ok) setSuccessMessage("Ticket code copied.");
                  }}
                  title="Click to copy ticket code"
                  className="rounded-md bg-(--color-accent-soft) px-2 py-0.5 font-bold text-(--color-accent-text) transition hover:bg-(--color-accent-soft)/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)"
                >
                  {ticket.ticketCode}
                </button>
                <span className="text-(--color-text-secondary)" title={formatDate(ticket.createdAt)}>{timeAgo(ticket.createdAt)}</span>
                <StatusBadge status={ticket.status} />
                <span className="text-(--color-text-secondary)">•</span>
                <span className="font-medium text-(--color-text)">{ticket.departmentName || "Unassigned"}</span>
              </div>
              <h2 className="display-heading truncate text-3xl text-(--color-text)">{ticket.title}</h2>
            </div>

            {canAssign && (
              <div className="w-full rounded-xl border border-(--color-border) bg-(--color-surface-secondary) p-2 sm:w-auto sm:max-w-sm shadow-inner">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    value={assignmentEmployeeId}
                    onChange={(e) => { setAssignmentEmployeeId(e.target.value); setAssignmentError(""); }}
                    disabled={loadingEmployees || assignBusy}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-(--color-border) bg-(--color-surface) px-2 text-xs text-(--color-text) outline-none focus:border-(--color-accent)"
                  >
                    <option value="">{loadingEmployees ? "Loading…" : "Select employee"}</option>
                    {assignableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.fullName} ({emp.employeeId})</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleAssignTicket()}
                    disabled={!assignmentEmployeeId || assignBusy || loadingEmployees || String(assignedId ?? "") === assignmentEmployeeId}
                    className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-(--color-accent) px-3 text-xs font-semibold text-white transition hover:bg-(--color-accent-hover) disabled:opacity-50"
                  >
                    {assignButtonText}
                  </button>
                </div>
                {assignmentError && <p className="mt-1 text-[11px] text-(--color-danger-text)">{assignmentError}</p>}
              </div>
            )}
          </div>
        </section>

        <div className="grid items-start gap-4 xl:h-[calc(100vh-220px)] xl:min-h-0 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className={`flex flex-col xl:h-full xl:min-h-0 ${cardClass}`}>
            <CardHeader
              icon="activity"
              title="Activity Feed"
              subtitle="Timeline and conversation history"
              action={
                <button type="button" onClick={() => { void loadTicketLifecycle(ticket.id); void loadTicketWorkflow(ticket.id); }} disabled={loadingLifecycle || loadingWorkflow} className={`${linkButton} shrink-0 px-2 py-1 text-xs`}>
                  {loadingLifecycle || loadingWorkflow ? "Refreshing…" : "Refresh"}
                </button>
              }
            />
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {workflowError && <Notice tone="error">{workflowError}</Notice>}
              {loadingLifecycle || loadingWorkflow ? (
                <TimelineSkeleton />
              ) : combinedFeed.length === 0 ? (
                <p className="py-8 text-center text-sm text-(--color-text-secondary)">No activity yet.</p>
              ) : (
                <div className="space-y-1">
                  {combinedFeed.map((item, i) => (
                    <div key={i} className="relative flex gap-4">
                      <div className="flex flex-col items-center">
                        {item.type === "event" ? (() => {
                          const itemData = item.data as ReturnType<typeof readLifecycleEvent>;
                          const kindStyle = eventKindStyles[itemData.kind] ?? eventKindStyles.activity;
                          return (
                            <span className={`mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-(--color-surface-secondary) ring-4 ring-(--color-surface) ${kindStyle.tint}`}>
                              <Icon name={kindStyle.icon} size={14} />
                            </span>
                          );
                        })() : (
                          <Avatar name={(item.data as TicketComment).userName || "User"} />
                        )}
                        {i !== combinedFeed.length - 1 && <div className="my-1 w-px flex-1 bg-(--color-border)" />}
                      </div>
                      <div className="min-w-0 flex-1 pb-4">
                        {item.type === "event" ? (() => {
                          const itemData = item.data as ReturnType<typeof readLifecycleEvent>;
                          return (
                            <div className="pt-1">
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <p className="text-sm font-semibold text-(--color-text) capitalize">{itemData.heading}</p>
                                <span className="text-xs text-(--color-text-secondary)" title={formatDateTime(itemData.timestamp)}>{timeAgo(itemData.timestamp, itemData.dateLabel)}</span>
                              </div>
                              {itemData.description && <p className="mt-0.5 text-sm text-(--color-text-secondary)">{itemData.description}</p>}
                              {itemData.actor && <p className="mt-0.5 text-xs text-(--color-text-secondary)">by {itemData.actor}</p>}
                            </div>
                          );
                        })() : (
                          <div className="pt-1">
                            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                              <div className="flex items-baseline gap-2">
                                <span className="text-sm font-semibold text-(--color-text)">{(item.data as TicketComment).userName || "User"}</span>
                                <span className="text-[11px] font-medium capitalize text-(--color-text-secondary)">{String((item.data as TicketComment).userRole || "").replaceAll("_", " ")}</span>
                              </div>
                              <time className="text-xs text-(--color-text-secondary)" title={formatDateTime((item.data as TicketComment).createdAt, "Time unavailable")}>{timeAgo((item.data as TicketComment).createdAt)}</time>
                            </div>
                            <div className="rounded-xl rounded-tl-sm border border-(--color-border) bg-(--color-surface-secondary) px-4 py-2.5 text-sm leading-relaxed text-(--color-text) whitespace-pre-wrap wrap-break-word">
                              {(item.data as TicketComment).comment}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {pendingResolution && (
                <div className="mt-6 rounded-xl border border-(--color-warning-text)/20 bg-(--color-warning-bg) p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-(--color-warning-text)">Submitted resolution</h4>
                    <StatusBadge status={pendingResolution.status} />
                  </div>
                  <p className="text-sm leading-relaxed text-(--color-warning-text)">{pendingResolution.resolutionComment}</p>
                  <p className="mt-2 text-xs text-(--color-warning-text)/80">Submitted by {pendingResolution.submittedByName || "Assigned employee"} on {formatDateTime(pendingResolution.createdAt)}</p>
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-(--color-border) bg-(--color-surface) p-4 sm:p-5">
              {canComment && (
                <form onSubmit={(e) => { e.preventDefault(); if (commentDraft.trim()) void handleWorkflowAction("/comments", "POST", { comment: commentDraft.trim() }, "Comment added.", "comment"); }} className="flex gap-3">
                  <Avatar name={user.name} large />
                  <div className="flex-1">
                    <textarea
                      value={commentDraft}
                      onChange={(e) => setCommentDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          if (commentDraft.trim() && !savingWorkflow) {
                            void handleWorkflowAction("/comments", "POST", { comment: commentDraft.trim() }, "Comment added.", "comment");
                          }
                        }
                      }}
                      rows={2}
                      placeholder="Write a reply… (Ctrl/⌘ + Enter to send)"
                      disabled={savingWorkflow}
                      className={`${textareaClass} bg-(--color-surface-secondary) border-transparent focus:border-(--color-accent) focus:bg-(--color-surface)`}
                    />
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-(--color-text-secondary)">{commentDraft.length} chars</span>
                      <button type="submit" disabled={!commentDraft.trim() || savingWorkflow} className={`${primaryButton} h-9 px-4 text-xs`}>
                        {commentBusy ? "Sending…" : "Post Reply"}
                      </button>
                    </div>
                  </div>
                </form>
              )}
              {canSubmitResolution && (
                <form onSubmit={(e) => { e.preventDefault(); if (resolutionDraft.trim().length >= 5) void handleWorkflowAction("/resolution", "POST", { resolutionComment: resolutionDraft.trim() }, "Resolution submitted.", "resolution"); }} className="mt-4 border-t border-(--color-border) pt-4">
                  <h4 className="mb-2 text-sm font-semibold text-(--color-text)">Submit Resolution</h4>
                  <textarea
                    value={resolutionDraft}
                    onChange={(e) => setResolutionDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                        e.preventDefault();
                        if (resolutionDraft.trim().length >= 5 && !savingWorkflow) {
                          void handleWorkflowAction("/resolution", "POST", { resolutionComment: resolutionDraft.trim() }, "Resolution submitted.", "resolution");
                        }
                      }
                    }}
                    rows={2}
                    placeholder="Describe how the issue was resolved… (Ctrl/⌘ + Enter to submit)"
                    disabled={savingWorkflow}
                    className={`${textareaClass} bg-(--color-surface-secondary) border-transparent focus:border-(--color-accent) focus:bg-(--color-surface)`}
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-(--color-text-secondary)">{resolutionDraft.trim().length < 5 ? "At least 5 characters" : ""}</span>
                    <button type="submit" disabled={resolutionDraft.trim().length < 5 || savingWorkflow} className={`${primaryButton} h-9 px-4 text-xs`}>
                      {resolutionBusy ? "Submitting…" : "Submit Resolution"}
                    </button>
                  </div>
                </form>
              )}
              {canReviewResolution && pendingResolution && (
                <div className="mt-4 border-t border-(--color-border) pt-4">
                  <h4 className="mb-2 text-sm font-semibold text-(--color-text)">Review Resolution</h4>
                  <textarea
                    value={reviewDraft}
                    onChange={(e) => setReviewDraft(e.target.value)}
                    rows={2}
                    placeholder="Add a review note (optional)…"
                    disabled={savingWorkflow}
                    className={`${textareaClass} bg-(--color-surface-secondary) border-transparent focus:border-(--color-accent) focus:bg-(--color-surface)`}
                  />
                  <div className="mt-2 flex gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => void handleRejectResolution()}
                      disabled={savingWorkflow}
                      className={`${secondaryButton} h-9 px-4 text-xs`}
                    >
                      {reviewBusy ? "Processing…" : "Reject"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleWorkflowAction(`/resolution/${pendingResolution.id}/review`, "PATCH", { decision: "approved", reviewComment: reviewDraft.trim() || null }, "Resolution approved.", "review")}
                      disabled={savingWorkflow}
                      className={`${primaryButton} h-9 px-4 text-xs`}
                    >
                      {reviewBusy ? "Processing…" : "Approve & Close"}
                    </button>
                  </div>
                </div>
              )}
              {!canComment && !canSubmitResolution && !canReviewResolution && (
                <p className="py-2 text-center text-xs text-(--color-text-secondary)">This ticket is currently closed or pending transfer. You cannot add replies right now.</p>
              )}
            </div>
          </div>

          <aside className="space-y-4 xl:h-full xl:min-h-0 xl:overflow-y-auto">
            <section className={`overflow-hidden ${cardClass}`}>
              <CardHeader title="Ticket details" />
              <dl className="divide-y divide-(--color-border) px-5">
                <DetailRow label="Department" icon="building">{ticket.departmentName || "Unassigned"}</DetailRow>
                <DetailRow label="Requester" icon="user">{ticket.requesterName || "Not available"}</DetailRow>
                <DetailRow label="Requester dept" icon="building">{(ticket as TicketWithAssignment).requesterDepartmentName || "—"}</DetailRow>
                <DetailRow label="Created" icon="calendar"><span title={formatDate(ticket.createdAt)}>{timeAgo(ticket.createdAt)}</span></DetailRow>
                <DetailRow label="Assigned to" icon="arrow">{assignedLabel}</DetailRow>
              </dl>
              <div className="border-t border-(--color-border) bg-(--color-surface-secondary) p-5">
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-(--color-text-secondary)">Description</h4>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-(--color-text)">{ticket.description || "No description provided."}</p>
              </div>
            </section>
            {canTransfer && (
              <section className={`p-5 ${cardClass}`}>
                <h3 className="mb-1 text-sm font-semibold text-(--color-text)">Actions</h3>
                <p className="mb-4 text-xs text-(--color-text-secondary)">Move this ticket to another department.</p>
                <button
                  type="button"
                  onClick={() => { setTransferTicketId(ticket.id); setActivePage("transfers"); }}
                  className={`${secondaryButton} h-9 w-full text-xs`}
                >
                  <Icon name="transfer" size={16} />
                  Transfer Ticket
                </button>
              </section>
            )}
          </aside>
        </div>
      </div>
    );
  }

  function renderTicketsPage() {
    if (selectedTicket) return renderTicketDetail(selectedTicket);
    if (showCreateForm) return <CreateTicketForm onSuccess={handleTicketCreated} onCancel={() => setShowCreateForm(false)} />;

    const title = user.role === "employee" ? "My tickets" : user.role === "department_head" ? "Department tickets" : "All tickets";

    const quickFilterOptions: { key: QuickFilter; label: string }[] = [
      { key: "all", label: "All" },
      ...(user.role !== "master" ? [{ key: "mine" as QuickFilter, label: "Assigned to me" }] : []),
      ...(user.role !== "employee" ? [{ key: "unassigned" as QuickFilter, label: "Unassigned" }] : []),
      { key: "review", label: "Needs my review" },
    ];

    return (
      <div className="space-y-6">
        <PageHeader
          title={title}
          subtitle="Search, filter and track support requests."
          action={
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
                <span className="sr-only">Search tickets</span>
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-(--color-text-secondary)">
                  <Icon name="search" size={16} />
                </span>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Filter tickets"
                  className="h-10 w-full rounded-xl border border-(--color-border) bg-(--color-surface) pr-3 pl-9 text-base text-(--color-text) outline-none transition placeholder:text-(--color-text-secondary) focus:border-(--color-accent) sm:text-sm shadow-(--shadow-xs)"
                />
              </label>
              <button type="button" onClick={startCreateTicket} className={`${primaryButton} shrink-0`}>
                <Icon name="plus" size={16} />
                <span className="hidden sm:inline">New ticket</span>
              </button>
            </div>
          }
        />

        {successMessage && <Notice tone="success">{successMessage}</Notice>}

        <div className="flex flex-wrap gap-2">
          {quickFilterOptions.map((chip) => {
            const active = quickFilter === chip.key;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setQuickFilter(chip.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${focusRing} ${
                  active
                    ? "border-(--color-accent) bg-(--color-accent-soft) text-(--color-accent-text)"
                    : "border-(--color-border) bg-(--color-surface) text-(--color-text-secondary) hover:bg-(--color-surface-secondary) hover:text-(--color-text)"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-(--color-border)">
          <div role="tablist" aria-label="Ticket view" className="flex gap-5">
            {([{ id: "kanban", label: "Board" }, { id: "list", label: "List" }] as const).map((tab) => {
              const active = ticketView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTicketView(tab.id)}
                  className={`-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition ${focusRing} ${active ? "border-(--color-accent) text-(--color-accent)" : "border-transparent text-(--color-text-secondary) hover:text-(--color-text)"}`}
                >
                  {tab.label}
                  {active && (
                    <span className="rounded-full border border-(--color-accent) px-2 py-px text-[11px] font-semibold">{hasLoadedOnce ? filteredTickets.length : "…"}</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-2">
            {user.role === "master" && (
              <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} aria-label="Filter by department" className={compactSelectClass}>
                <option value="all">All Departments</option>
                {uniqueDepartments.map((dept) => <option key={dept} value={dept}>{dept}</option>)}
              </select>
            )}
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by status" className={compactSelectClass}>
              {statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)} aria-label="Sort tickets" className={compactSelectClass}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
            <button type="button" onClick={() => void loadTickets()} disabled={loadingTickets} className={`${linkButton} px-2 py-1 text-xs disabled:opacity-50`}>
              Refresh
            </button>
          </div>
        </div>

        {renderTicketList(filteredTickets)}
      </div>
    );
  }

  function renderOverviewPage() {
    const ticketLabel = user.role === "master" ? "All tickets" : user.role === "department_head" ? "Department tickets" : "My tickets";
    const groupCounts = statusGroups.map((group) => ({ ...group, count: tickets.filter((ticket) => group.statuses.includes(ticket.status)).length }));
    const total = tickets.length;

    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    let consumed = 0;
    const segments = groupCounts.map((group) => {
      const length = total ? (group.count / total) * circumference : 0;
      const segment = { ...group, length, offset: consumed };
      consumed += length;
      return segment;
    });

    const recentTickets = [...tickets].sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return (Number.isNaN(dateB) ? 0 : dateB) - (Number.isNaN(dateA) ? 0 : dateA);
    }).slice(0, 5);

    const countFor = (key: string) => groupCounts.find((group) => group.key === key)?.count ?? 0;

    const stats = [
      { label: ticketLabel, value: total, description: "Total support requests", icon: "ticket" as IconName, tone: "slate" as Tone, showShare: false, filterKey: "all" },
      { label: "New", value: countFor("new"), description: "Waiting for assignment", icon: "clock" as IconName, tone: "indigo" as Tone, showShare: true, filterKey: "new" },
      { label: "Open", value: countFor("open"), description: "Currently being handled", icon: "trend" as IconName, tone: "sky" as Tone, showShare: true, filterKey: "open" },
      { label: "Resolved", value: countFor("resolved"), description: "Awaiting final approval", icon: "checkCircle" as IconName, tone: "amber" as Tone, showShare: true, filterKey: "resolved" },
      { label: "Closed", value: countFor("closed"), description: "Marked as closed", icon: "checkCircle" as IconName, tone: "emerald" as Tone, showShare: true, filterKey: "closed" },
    ];

    const welcomeMessage = user.role === "employee" ? "Here's an overview of your support requests." : user.role === "department_head" ? "Here's what's happening in your department." : "Here's what's happening across your helpdesk.";

    const attentionItems: { label: string; count: number; onClick: () => void }[] = [];
    if (attentionCounts.pendingReview > 0) {
      attentionItems.push({
        label: "awaiting your review",
        count: attentionCounts.pendingReview,
        onClick: () => {
          setQuickFilter("review");
          setStatusFilter("resolved");
          setDepartmentFilter("all");
          setSearchQuery("");
          setSelectedTicket(null);
          setShowCreateForm(false);
          setActivePage("tickets");
          setTicketView("list");
        },
      });
    }
    if ((user.role === "master" || user.role === "department_head") && attentionCounts.unassigned > 0) {
      attentionItems.push({
        label: "unassigned",
        count: attentionCounts.unassigned,
        onClick: () => {
          setQuickFilter("unassigned");
          setStatusFilter("all");
          setDepartmentFilter("all");
          setSearchQuery("");
          setSelectedTicket(null);
          setShowCreateForm(false);
          setActivePage("tickets");
          setTicketView("list");
        },
      });
    }
    if (user.role === "employee" && attentionCounts.myActive > 0) {
      attentionItems.push({
        label: "active on your queue",
        count: attentionCounts.myActive,
        onClick: () => {
          setQuickFilter("mine");
          setStatusFilter("all");
          setDepartmentFilter("all");
          setSearchQuery("");
          setSelectedTicket(null);
          setShowCreateForm(false);
          setActivePage("tickets");
          setTicketView("list");
        },
      });
    }

    return (
      <div className="space-y-6">
        <section className={`relative overflow-hidden bg-linear-to-br from-(--color-accent-soft) to-(--color-surface) p-6 sm:p-8 ${cardClass}`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="display-heading text-3xl sm:text-4xl text-(--color-text)">Welcome back, {user.name}</h2>
              <p className="mt-2 text-sm text-(--color-text-secondary)">{welcomeMessage}</p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button type="button" onClick={() => void loadTickets()} disabled={loadingTickets} className={`${secondaryButton} flex-1 sm:flex-none`}>
                {loadingTickets ? "Refreshing…" : "Refresh"}
              </button>
              <button type="button" onClick={startCreateTicket} className={`${primaryButton} flex-1 sm:flex-none`}>
                <Icon name="plus" size={16} /> New ticket
              </button>
            </div>
          </div>
          {attentionItems.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {attentionItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className={`inline-flex items-center gap-2 rounded-full border border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-xs font-medium text-(--color-text) shadow-(--shadow-xs) transition hover:-translate-y-0.5 hover:shadow-(--shadow-sm) ${focusRing}`}
                >
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-(--color-accent) px-1.5 text-[11px] font-bold text-white tabular-nums">
                    {item.count}
                  </span>
                  <span>{item.label}</span>
                  <Icon name="chevron" size={12} />
                </button>
              ))}
            </div>
          )}
        </section>

        {ticketError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--color-border) px-4 py-3 bg-(--color-surface) shadow-sm">
            <p className="text-sm text-(--color-danger-text)">{ticketError}</p>
            <button type="button" onClick={() => void loadTickets()} className={linkButton}>Try again</button>
          </div>
        )}

        <motion.section
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
          aria-label="Ticket statistics"
          className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-5"
        >
          {stats.map((stat) => {
            const tone = toneStyles[stat.tone];
            const share = total > 0 ? Math.round((stat.value / total) * 100) : 0;
            return (
              <motion.button
                key={stat.label}
                variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } }}
                whileHover={{ y: -4, boxShadow: "var(--shadow-md)" }}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={() => openTicketsWithFilter(stat.filterKey)}
                className={`group relative overflow-hidden p-5 text-left rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-xs) transition-colors ${focusRing}`}
              >
                <div className="pointer-events-none absolute -top-16 -right-16 size-40 rounded-full bg-(--color-accent) opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-[0.08]" />
                <div className="flex items-start justify-between gap-3 relative">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-(--color-text-secondary)">{stat.label}</p>
                    <p className="mt-2 text-4xl font-bold tracking-tight text-(--color-text) tabular-nums display-heading">
                      {hasLoadedOnce ? <AnimatedNumber value={stat.value} /> : "—"}
                    </p>
                  </div>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tone.soft}`}>
                    <Icon name={stat.icon} size={20} />
                  </span>
                </div>
                <p className="mt-3 text-xs text-(--color-text-secondary) relative">
                  {stat.description}{stat.showShare && total > 0 && hasLoadedOnce ? ` · ${share}%` : ""}
                </p>
                {stat.showShare && (
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-(--color-surface-secondary) relative">
                    <div className={`h-full rounded-full transition-all duration-1000 ease-out ${tone.bg}`} style={{ width: hasLoadedOnce ? `${share}%` : "0%" }} />
                  </div>
                )}
              </motion.button>
            );
          })}
        </motion.section>

        {user.role === "master" && departmentStats.length > 0 && (
          <section aria-label="Department breakdown" className="space-y-3">
            <h3 className="text-sm font-semibold text-(--color-text)">Department Overview</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {departmentStats.map((dept) => (
                <button
                  key={dept.name}
                  type="button"
                  onClick={() => { setDepartmentFilter(dept.name); setStatusFilter("all"); setSearchQuery(""); setQuickFilter("all"); setActivePage("tickets"); setTicketView("list"); }}
                  className={`group flex flex-col p-4 text-left transition-all hover:-translate-y-1 hover:shadow-(--shadow-md) rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-xs) ${focusRing}`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="truncate text-sm font-semibold text-(--color-text)" title={dept.name}>{dept.name}</span>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-(--color-surface-secondary) text-(--color-text-secondary) transition group-hover:bg-(--color-accent-soft) group-hover:text-(--color-accent)">
                      <Icon name="building" size={16} />
                    </span>
                  </div>
                  <div className="mt-4 flex items-center gap-4 text-xs">
                    <div>
                      <span className="block text-(--color-text-secondary)">Total</span>
                      <span className="text-lg font-bold text-(--color-text)">{dept.total}</span>
                    </div>
                    <div>
                      <span className="block text-(--color-text-secondary)">Open</span>
                      <span className="text-lg font-bold text-sky-600">{dept.open}</span>
                    </div>
                    <div>
                      <span className="block text-(--color-text-secondary)">Resolved</span>
                      <span className="text-lg font-bold text-amber-600">{dept.resolved}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]">
          <section aria-labelledby="recent-tickets-heading" className={`min-w-0 overflow-hidden ${cardClass}`}>
            <div className="flex items-center justify-between gap-3 border-b border-(--color-border) px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className={chipClass}><Icon name="list" size={18} /></span>
                <div className="min-w-0">
                  <h3 id="recent-tickets-heading" className="text-sm font-semibold text-(--color-text)">Recent tickets</h3>
                  <p className="mt-0.5 truncate text-xs text-(--color-text-secondary)">The latest support requests</p>
                </div>
              </div>
              <button type="button" onClick={openTickets} className={`${linkButton} inline-flex shrink-0 items-center gap-1`}>
                View all <Icon name="arrow" size={16} />
              </button>
            </div>
            {!hasLoadedOnce ? (
              <div className="space-y-4 p-5" role="status" aria-label="Loading tickets">
                {[1, 2, 3, 4].map((item) => (
                  <div key={item} className="flex animate-pulse items-center gap-3">
                    <div className="size-9 rounded-full bg-(--color-surface-secondary)" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="h-3 w-2/3 rounded bg-(--color-surface-secondary)" />
                      <div className="h-2.5 w-1/2 rounded bg-(--color-surface-secondary)" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentTickets.length === 0 ? (
              <EmptyState title="No tickets yet" message="Once a support request is created, it will appear here." action={<button type="button" onClick={startCreateTicket} className={primaryButton}><Icon name="plus" size={16} />Create a ticket</button>} />
            ) : (
              <div>
                {recentTickets.map((ticket) => (
                  <TicketRow key={ticket.id} ticket={ticket} showRequester={showRequester} onClick={() => openTicketDetails(ticket)} />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="ticket-status-heading" className={`overflow-hidden ${cardClass}`}>
            <div className="border-b border-(--color-border) px-5 py-4">
              <h3 id="ticket-status-heading" className="text-sm font-semibold text-(--color-text)">Ticket status</h3>
              <p className="mt-0.5 text-xs text-(--color-text-secondary)">Distribution of current requests</p>
            </div>
            <div className="space-y-6 p-5">
              <div className="relative mx-auto size-36" role="img" aria-label={`Ticket status distribution: ${groupCounts.map((group) => `${group.title} ${group.count}`).join(", ")}`}>
                <svg viewBox="0 0 100 100" className="size-full -rotate-90">
                  <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="10" style={{ stroke: "var(--color-surface-secondary)" }} />
                  {hasLoadedOnce && segments.filter((segment) => segment.length > 0).map((segment) => (
                    <circle
                      key={segment.key}
                      cx="50" cy="50" r={radius} fill="none" strokeWidth="10"
                      className={toneStyles[segment.tone].stroke}
                      strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                      strokeDashoffset={-segment.offset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-(--color-text) tabular-nums">{hasLoadedOnce ? total : "—"}</span>
                  <span className="text-xs text-(--color-text-secondary)">Total</span>
                </div>
              </div>
              <ul className="space-y-1">
                {groupCounts.map((group) => (
                  <li key={group.key}>
                    <button
                      type="button"
                      onClick={() => openTicketsWithFilter(group.key)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm transition hover:bg-(--color-surface-secondary) ${focusRing}`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5 text-(--color-text)">
                        <span className={`size-2.5 shrink-0 rounded-full ${toneStyles[group.tone].dot}`} />
                        <span className="truncate">{group.title}</span>
                      </span>
                      <span className="flex items-baseline gap-2">
                        <span className="text-xs text-(--color-text-secondary) tabular-nums">{hasLoadedOnce && total > 0 ? `${Math.round((group.count / total) * 100)}%` : ""}</span>
                        <span className="w-6 text-right font-semibold text-(--color-text) tabular-nums">{hasLoadedOnce ? group.count : "—"}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
    );
  }

  function renderContent() {
    let content;
    switch (activePage) {
      case "tickets": content = renderTicketsPage(); break;
      case "overview": content = renderOverviewPage(); break;
      case "transfers": content = <TicketTransfersPage user={user} initialTicketId={transferTicketId} />; break;
      case "employees": content = <EmployeesPage />; break;
      case "departments": content = <DepartmentsPage />; break;
      default: content = null;
    }

    return (
      <AnimatePresence mode="wait">
        <motion.div
          key={activePage + (selectedTicket?.id ?? "list") + (showCreateForm ? "create" : "")}
          initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -12, filter: "blur(4px)" }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="h-full"
        >
          {content}
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-(--color-bg) text-(--color-text) md:flex">
        <Sidebar
          role={user.role}
          activePage={activePage}
          onNavigate={(page) => {
            setActivePage(page);
            setShowCreateForm(false);
            setSelectedTicket(null);
            setSuccessMessage("");
            setTicketOpenedFrom(null);
          }}
        />
        <div className="min-w-0 flex-1">
          <Topbar
            user={user}
            title={pageTitles[activePage] ?? "Overview"}
            tickets={tickets}
            loadingTickets={loadingTickets}
            ticketError={ticketError}
            onSelectTicket={openTicketDetails}
            onLogout={onLogout}
          />
          <main className="mx-auto w-full max-w-[1600px] px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
            {renderContent()}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}