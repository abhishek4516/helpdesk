import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import type { LoggedInUser } from '../types/auth'

interface Department {
  id: number
  name: string
  departmentCode: string
}

type TransferStatus = 'pending' | 'approved' | 'rejected'

interface TransferRequest {
  id: number
  ticketId: number
  ticketCode: string
  title: string
  requestedByUserId: number
  requestedByName: string
  fromDepartmentId: number
  fromDepartmentName: string
  toDepartmentId: number
  toDepartmentName: string
  destinationHeadUserId: number | null
  reason: string
  status: TransferStatus
  reviewedByUserId: number | null
  reviewedByName: string | null
  reviewComment: string | null
  createdAt: string
  reviewedAt: string | null
}

interface TicketTransfersPageProps {
  user: LoggedInUser
  initialTicketId?: number | null
  initialTicketCode?: string | null
  initialTicketTitle?: string | null
  initialTicketDepartmentId?: number | null
}

type StatusFilter = 'all' | TransferStatus

const API_URL: string =
  (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ??
  'http://localhost:5000/api/tickets'

const MIN_REASON = 5
const MAX_REASON = 2000
const MAX_COMMENT = 1000
const PAGE_SIZE = 20

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
]

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--color-accent)'

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
}

function parseTicketId(value: number | null | undefined): number | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

async function api<T extends { success?: boolean; message?: string }>(
  url: string,
  fallbackError: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, { credentials: 'include', ...init })
  } catch {
    throw new Error('Cannot reach the server. Check your connection and try again.')
  }

  // eslint-disable-next-line no-useless-assignment
  let data: T | null = null
  try {
    data = (await response.json()) as T
  } catch {
    data = null
  }

  if (!response.ok || !data || !data.success) {
    throw new Error(data?.message || fallbackError)
  }
  return data
}

const STATUS_STYLES: Record<
  TransferStatus,
  { badgeClass: string; label: string }
> = {
  pending: {
    badgeClass: 'bg-(--color-warning-bg) text-(--color-warning-text)',
    label: 'Pending',
  },
  approved: {
    badgeClass: 'bg-(--color-success-bg) text-(--color-success-text)',
    label: 'Approved',
  },
  rejected: {
    badgeClass: 'bg-(--color-danger-bg) text-(--color-danger-text)',
    label: 'Rejected',
  },
}

function StatusIcon({ status }: { status: TransferStatus }) {
  const common = {
    width: 12,
    height: 12,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  if (status === 'approved')
    return (
      <svg {...common}>
        <path d="M3 8.5l3.2 3L13 4.5" />
      </svg>
    )
  if (status === 'rejected')
    return (
      <svg {...common}>
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    )
  return (
    <svg {...common}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.5V8l2.2 1.4" />
    </svg>
  )
}

function StatusBadge({ status }: { status: TransferStatus }) {
  const s = STATUS_STYLES[status]
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider ${s.badgeClass}`}
    >
      <StatusIcon status={status} />
      {s.label}
    </span>
  )
}

function Spinner() {
  return (
    <svg
      className="h-4 w-4 animate-spin motion-reduce:animate-none"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 00-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  )
}

function Banner({
  tone,
  children,
  onDismiss,
}: {
  tone: 'success' | 'danger' | 'warning'
  children: React.ReactNode
  onDismiss?: () => void
}) {
  const toneClasses = {
    success: 'bg-(--color-success-bg) text-(--color-success-text)',
    danger: 'bg-(--color-danger-bg) text-(--color-danger-text)',
    warning: 'bg-(--color-warning-bg) text-(--color-warning-text)',
  }[tone]

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 rounded-xl p-4 text-sm shadow-sm ${toneClasses}`}
    >
      <div className="min-w-0 wrap-break-word font-medium">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className={`-m-1 shrink-0 rounded-lg p-1 opacity-70 transition hover:opacity-100 ${FOCUS_RING}`}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      )}
    </div>
  )
}

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-(--color-surface-secondary) text-(--color-text-secondary)">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M9 15h6M9 11h2" />
        </svg>
      </div>
      <h3 className="mt-4 text-sm font-semibold text-(--color-text)">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-(--color-text-secondary)">{description}</p>
    </div>
  )
}

export default function TicketTransfersPage({
  user,
  initialTicketId = null,
  initialTicketCode = null,
  initialTicketTitle = null,
  initialTicketDepartmentId = null,
}: TicketTransfersPageProps) {
  const ticketId = parseTicketId(initialTicketId)

  const [departments, setDepartments] = useState<Department[]>([])
  const [requests, setRequests] = useState<TransferRequest[]>([])
  const [toDepartmentId, setToDepartmentId] = useState('')
  const [reason, setReason] = useState('')
  const [reviewComments, setReviewComments] = useState<Record<number, string>>({})
  const [reviewErrors, setReviewErrors] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [reviewingId, setReviewingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const latestLoad = useRef(0)
  const resultRef = useRef<HTMLDivElement>(null)
  const isEmployee = user.role === 'employee'

  const canReviewRequest = useCallback(
    (request: TransferRequest) =>
      user.role === 'master' ||
      (user.role === 'department_head' && request.destinationHeadUserId === user.id),
    [user.id, user.role],
  )
  const isReviewer = user.role === 'master' || user.role === 'department_head'

  const loadData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    const loadId = ++latestLoad.current
    if (mode === 'initial') setLoading(true)
    else setRefreshing(true)
    setError('')

    try {
      const [departmentData, requestData] = await Promise.all([
        api<{ success: boolean; message?: string; departments?: Department[] }>(
          `${API_URL}/departments`,
          'Unable to load departments.',
        ),
        api<{ success: boolean; message?: string; requests?: TransferRequest[] }>(
          `${API_URL}/transfer-requests`,
          'Unable to load transfer requests.',
        ),
      ])

      if (loadId !== latestLoad.current) return
      setDepartments(departmentData.departments ?? [])
      setRequests(requestData.requests ?? [])
    } catch (err) {
      if (loadId !== latestLoad.current) return
      setError(err instanceof Error ? err.message : 'Unable to load transfer information.')
    } finally {
      if (loadId === latestLoad.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadData('initial')
    const ref = latestLoad
    return () => {
      ref.current += 1
    }
  }, [loadData])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 6000)
    return () => window.clearTimeout(timer)
  }, [message])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, search])

  const visibleRequests = useMemo(
    () =>
      requests
        .filter(
          (r) =>
            user.role === 'master' ||
            (user.role === 'department_head' &&
              r.destinationHeadUserId === user.id) ||
            r.requestedByUserId === user.id,
        )
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1
          if (b.status === 'pending' && a.status !== 'pending') return 1
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        }),
    [requests, user.id, user.role],
  )

  const counts = useMemo(() => {
    const base = { all: visibleRequests.length, pending: 0, approved: 0, rejected: 0 }
    for (const r of visibleRequests) base[r.status] += 1
    return base
  }, [visibleRequests])

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase()
    return visibleRequests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!q) return true
      return (
        r.ticketCode.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.requestedByName.toLowerCase().includes(q) ||
        r.fromDepartmentName.toLowerCase().includes(q) ||
        r.toDepartmentName.toLowerCase().includes(q) ||
        String(r.ticketId) === q
      )
    })
  }, [visibleRequests, statusFilter, search])

  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedRequests = useMemo(
    () => filteredRequests.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRequests, safePage],
  )

  const pendingForTicket = useMemo(
    () =>
      ticketId == null
        ? undefined
        : requests.find((r) => r.ticketId === ticketId && r.status === 'pending'),
    [requests, ticketId],
  )

  const pendingIsMine = pendingForTicket
    ? pendingForTicket.requestedByUserId === user.id
    : false

  const destinationOptions = useMemo(() => {
    if (initialTicketDepartmentId == null) return departments
    return departments.filter((d) => d.id !== initialTicketDepartmentId)
  }, [departments, initialTicketDepartmentId])

  const reasonLength = reason.trim().length
  const canSubmit =
    ticketId != null &&
    !!toDepartmentId &&
    reasonLength >= MIN_REASON &&
    !submitting &&
    !pendingForTicket

  const ticketLabel =
    initialTicketCode && initialTicketTitle
      ? `${initialTicketCode} — ${initialTicketTitle}`
      : ticketId != null
        ? `#${ticketId}`
        : null

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setError('')
    setMessage('')

    if (ticketId == null || !toDepartmentId || reasonLength < MIN_REASON) {
      setError(
        `Select a destination department and enter a reason of at least ${MIN_REASON} characters.`,
      )
      return
    }
    if (pendingForTicket) {
      setError('This ticket already has a pending transfer request.')
      return
    }

    setSubmitting(true)
    try {
      const data = await api<{ success: boolean; message?: string }>(
        `${API_URL}/${encodeURIComponent(String(ticketId))}/transfer-requests`,
        'Unable to submit the transfer request.',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toDepartmentId: Number(toDepartmentId),
            reason: reason.trim(),
          }),
        },
      )
      setMessage(data.message || 'Transfer request submitted.')
      setToDepartmentId('')
      setReason('')
      await loadData('refresh')
      requestAnimationFrame(() => resultRef.current?.focus())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit the request.')
    } finally {
      setSubmitting(false)
    }
  }

  async function reviewRequest(requestId: number, decision: 'approved' | 'rejected') {
    if (reviewingId !== null) return
    const comment = reviewComments[requestId]?.trim() ?? ''

    setError('')
    setMessage('')
    setReviewErrors((current) => ({ ...current, [requestId]: '' }))

    if (decision === 'rejected' && comment.length < 3) {
      setReviewErrors((current) => ({
        ...current,
        [requestId]: 'Add a short comment explaining why this request is rejected.',
      }))
      return
    }

    setReviewingId(requestId)
    try {
      const data = await api<{ success: boolean; message?: string }>(
        `${API_URL}/transfer-requests/${requestId}/review`,
        'Unable to review the transfer request.',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision, reviewComment: comment || null }),
        },
      )
      setMessage(data.message || `Transfer request ${decision}.`)
      setReviewComments((current) => {
        const next = { ...current }
        delete next[requestId]
        return next
      })
      await loadData('refresh')
      requestAnimationFrame(() => resultRef.current?.focus())
    } catch (err) {
      setReviewErrors((current) => ({
        ...current,
        [requestId]:
          err instanceof Error ? err.message : 'Unable to review the request.',
      }))
    } finally {
      setReviewingId(null)
    }
  }

  return (
    // Removed max-w-5xl to allow the page to fill the layout width
    <div className="w-full space-y-6 pb-12">
      <header className="flex flex-col gap-1">
        <h2 className="text-2xl font-bold tracking-tight text-(--color-text)">
          Ticket transfers
        </h2>
        <p className="text-sm text-(--color-text-secondary)">
          {isEmployee
            ? 'Ask another department to take over a ticket and track your requests.'
            : 'Review requests to move tickets into your department.'}
        </p>
      </header>

      <div ref={resultRef} tabIndex={-1} className="space-y-3 outline-none" aria-live="polite">
        {message && (
          <Banner tone="success" onDismiss={() => setMessage('')}>
            {message}
          </Banner>
        )}
        {error && (
          <Banner tone="danger" onDismiss={() => setError('')}>
            {error}
          </Banner>
        )}
      </div>

      {isEmployee && (
        <section className="overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-sm">
          <div className="border-b border-(--color-border) bg-(--color-surface-secondary) px-6 py-4">
            <h3 className="text-base font-semibold text-(--color-text)">
              Request a transfer
            </h3>
          </div>
          
          <div className="p-6">
            {ticketId == null ? (
              <p className="text-sm text-(--color-text-secondary)">
                To request a transfer, open a ticket and choose "Request transfer".
              </p>
            ) : (
              <>
                <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-(--color-text-secondary)">Transferring ticket:</span>
                  <span className="inline-flex items-center rounded-md bg-(--color-accent-soft) px-2.5 py-1 font-semibold text-(--color-accent-text)">
                    {ticketLabel}
                  </span>
                </div>

                {pendingForTicket && (
                  <div className="mb-6">
                    <Banner tone="warning">
                      {pendingIsMine ? (
                        <>
                          You already submitted a transfer request for{' '}
                          <strong>{ticketLabel}</strong> to{' '}
                          <strong>{pendingForTicket.toDepartmentName}</strong> on{' '}
                          {formatDate(pendingForTicket.createdAt)}. You can submit
                          another once it has been reviewed.
                        </>
                      ) : (
                        <>
                          This ticket already has a pending transfer request to{' '}
                          <strong>{pendingForTicket.toDepartmentName}</strong>,
                          submitted on {formatDate(pendingForTicket.createdAt)}.
                          Wait until it has been reviewed before submitting again.
                        </>
                      )}
                    </Banner>
                  </div>
                )}

                <form onSubmit={submitRequest} className="space-y-5" noValidate>
                  <fieldset
                    disabled={submitting || !!pendingForTicket}
                    className="space-y-5 disabled:opacity-60"
                  >
                    {/* Form fields side-by-side using grid */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_2fr]">
                      <div>
                        <label
                          htmlFor="transfer-department"
                          className="block text-sm font-medium text-(--color-text)"
                        >
                          Destination department
                        </label>
                        <select
                          id="transfer-department"
                          required
                          value={toDepartmentId}
                          onChange={(event) => setToDepartmentId(event.target.value)}
                          className={`mt-1.5 w-full rounded-xl border border-(--color-border) bg-(--color-surface) px-3 py-2.5 text-sm text-(--color-text) outline-none focus:border-(--color-accent) focus:ring-1 focus:ring-(--color-accent) ${FOCUS_RING}`}
                        >
                          <option value="">
                            {loading ? 'Loading departments…' : 'Select a department'}
                          </option>
                          {destinationOptions.map((department) => (
                            <option key={department.id} value={department.id}>
                              {department.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="transfer-reason"
                            className="block text-sm font-medium text-(--color-text)"
                          >
                            Reason for transfer
                          </label>
                          <span className="text-xs text-(--color-text-secondary)">
                            {reason.length}/{MAX_REASON}
                          </span>
                        </div>
                        <textarea
                          id="transfer-reason"
                          required
                          minLength={MIN_REASON}
                          maxLength={MAX_REASON}
                          rows={3}
                          value={reason}
                          onChange={(event) => setReason(event.target.value)}
                          placeholder="Explain why this ticket needs another department…"
                          aria-describedby="transfer-reason-hint"
                          className={`mt-1.5 w-full resize-y rounded-xl border border-(--color-border) bg-(--color-surface) px-3 py-2.5 text-sm text-(--color-text) outline-none focus:border-(--color-accent) focus:ring-1 focus:ring-(--color-accent) ${FOCUS_RING}`}
                        />
                        <p
                          id="transfer-reason-hint"
                          className="mt-1.5 text-xs text-(--color-text-secondary)"
                        >
                          {reasonLength > 0 && reasonLength < MIN_REASON
                            ? `Add at least ${MIN_REASON - reasonLength} more character${MIN_REASON - reasonLength === 1 ? '' : 's'}.`
                            : `At least ${MIN_REASON} characters.`}
                        </p>
                      </div>
                    </div>
                  </fieldset>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className={`inline-flex items-center gap-2 rounded-xl bg-(--color-accent) px-5 py-2.5 text-sm font-semibold text-(--color-accent-contrast) shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                    >
                      {submitting && <Spinner />}
                      {submitting ? 'Submitting…' : 'Submit transfer request'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-(--color-border) bg-(--color-surface) shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-(--color-border) px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-(--color-text)">
              {isReviewer ? 'Transfer requests' : 'My transfer requests'}
            </h3>
            {isReviewer && counts.pending > 0 && (
              <p className="mt-0.5 text-sm text-(--color-text-secondary)">
                {counts.pending} waiting for review
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void loadData('refresh')}
            disabled={loading || refreshing}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-(--color-text-secondary) transition hover:bg-(--color-surface-secondary) hover:text-(--color-text) disabled:opacity-50 ${FOCUS_RING}`}
          >
            {(loading || refreshing) ? <Spinner /> : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            )}
            {loading || refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {!loading && visibleRequests.length > 0 && (
          <div className="flex flex-col gap-4 border-b border-(--color-border) bg-(--color-surface-secondary)/50 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
              {FILTERS.map((f) => {
                const active = statusFilter === f.value
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setStatusFilter(f.value)}
                    aria-pressed={active}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${FOCUS_RING} ${
                      active
                        ? 'bg-(--color-surface) text-(--color-text) shadow-sm ring-1 ring-(--color-border)'
                        : 'text-(--color-text-secondary) hover:bg-(--color-surface) hover:text-(--color-text)'
                    }`}
                  >
                    {f.label}{' '}
                    <span className={active ? 'opacity-100' : 'opacity-60'}>
                      {counts[f.value]}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="relative sm:w-72">
              <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-(--color-text-secondary)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
              </span>
              <label htmlFor="transfer-search" className="sr-only">
                Search transfer requests
              </label>
              <input
                id="transfer-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search requests..."
                className={`w-full rounded-lg border border-(--color-border) bg-(--color-surface) py-1.5 pl-9 pr-3 text-sm text-(--color-text) outline-none focus:border-(--color-accent) focus:ring-1 focus:ring-(--color-accent) ${FOCUS_RING}`}
              />
            </div>
          </div>
        )}

        {loading ? (
          <div className="p-6 space-y-6" role="status" aria-label="Loading transfer requests">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-4 animate-pulse motion-reduce:animate-none">
                <div className="flex-1 space-y-3 py-1">
                  <div className="h-4 w-1/3 rounded-md bg-(--color-surface-secondary)" />
                  <div className="h-3 w-1/2 rounded-md bg-(--color-surface-secondary)" />
                  <div className="h-12 w-full rounded-xl bg-(--color-surface-secondary) mt-4" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleRequests.length === 0 ? (
          <EmptyState
            title="No transfer requests yet"
            description={
              isEmployee
                ? 'Requests you submit from a ticket will show up here.'
                : 'Requests sent to your department will show up here.'
            }
          />
        ) : filteredRequests.length === 0 ? (
          <EmptyState
            title="No matching requests"
            description="Try adjusting your search or filters."
          />
        ) : (
          <div>
            <ul className="divide-y divide-(--color-border)">
              {pagedRequests.map((request) => {
                const reviewable =
                  canReviewRequest(request) && request.status === 'pending'
                const isBusy = reviewingId === request.id
                const commentId = `review-comment-${request.id}`
                const rowError = reviewErrors[request.id]

                return (
                  <li key={request.id} className="group p-6 transition hover:bg-(--color-surface-secondary)/30">
                    {/* Changed to a 2-column layout on large screens to fill space */}
                    <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                      
                      {/* Left Column: Core Info & Reason */}
                      <div className="flex-1 min-w-0 max-w-4xl">
                        <div className="flex items-center gap-3 mb-1.5">
                          <span className="text-sm font-semibold text-(--color-accent)">
                            {request.ticketCode}
                          </span>
                          <StatusBadge status={request.status} />
                        </div>
                        <h4 className="text-lg font-semibold text-(--color-text) leading-snug">
                          {request.title}
                        </h4>

                        <div className="mt-5 text-sm">
                          <p className="text-xs font-medium uppercase tracking-wider text-(--color-text-secondary) mb-1.5">Reason</p>
                          <p className="text-(--color-text) leading-relaxed whitespace-pre-wrap wrap-break-word">
                            {request.reason}
                          </p>
                        </div>

                        {request.reviewComment && (
                          <div className="mt-4 rounded-xl bg-(--color-surface-secondary) p-4 text-sm border border-(--color-border)">
                            <p className="text-xs font-medium uppercase tracking-wider text-(--color-text-secondary) mb-1.5">
                              Review note from {request.reviewedByName}
                            </p>
                            <p className="text-(--color-text) leading-relaxed whitespace-pre-wrap wrap-break-word">
                              {request.reviewComment}
                            </p>
                          </div>
                        )}

                        {request.reviewedByName && !request.reviewComment && (
                          <p className="mt-4 text-xs text-(--color-text-secondary)">
                            Reviewed by {request.reviewedByName} on{' '}
                            <time dateTime={request.reviewedAt ?? undefined}>
                              {formatDate(request.reviewedAt)}
                            </time>
                          </p>
                        )}
                      </div>

                      {/* Right Column: Metadata & Actions */}
                      <div className="shrink-0 lg:w-72 flex flex-col gap-4 lg:border-l lg:border-(--color-border) lg:pl-6 pt-4 lg:pt-0 border-t border-(--color-border) lg:border-t-0">
                        
                        {/* Meta details */}
                        <div className="space-y-3 text-sm">
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-(--color-text-secondary) mb-0.5">Department Transfer</p>
                            <div className="flex items-center gap-2 font-medium">
                              <span className="text-(--color-text-secondary)">{request.fromDepartmentName}</span>
                              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" className="text-(--color-text-secondary) opacity-50" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M2.5 8h11M9.5 4l4 4-4 4" />
                              </svg>
                              <span className="text-(--color-text)">{request.toDepartmentName}</span>
                            </div>
                          </div>
                          
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-(--color-text-secondary) mb-0.5">Requested By</p>
                            <p className="font-medium text-(--color-text)">{request.requestedByName}</p>
                          </div>

                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-(--color-text-secondary) mb-0.5">Date Requested</p>
                            <p className="text-(--color-text)">
                              <time dateTime={request.createdAt}>{formatDate(request.createdAt)}</time>
                            </p>
                          </div>
                        </div>

                        {/* Review Actions */}
                        {reviewable && (
                          <div className="mt-2 pt-4 border-t border-(--color-border)">
                            <h5 className="text-sm font-semibold text-(--color-text) mb-2">
                              Review Request
                            </h5>
                            <div className="space-y-3">
                              <div>
                                <label htmlFor={commentId} className="sr-only">
                                  Review comment
                                </label>
                                <textarea
                                  id={commentId}
                                  rows={2}
                                  maxLength={MAX_COMMENT}
                                  value={reviewComments[request.id] ?? ''}
                                  disabled={isBusy}
                                  onChange={(event) => {
                                    const value = event.target.value
                                    setReviewComments((current) => ({
                                      ...current,
                                      [request.id]: value,
                                    }))
                                    if (rowError)
                                      setReviewErrors((current) => ({
                                        ...current,
                                        [request.id]: '',
                                      }))
                                  }}
                                  placeholder="Optional note..."
                                  aria-invalid={rowError ? true : undefined}
                                  aria-describedby={rowError ? `${commentId}-error` : undefined}
                                  className={`w-full resize-none rounded-lg border bg-(--color-surface) px-3 py-2 text-sm text-(--color-text) outline-none focus:border-(--color-accent) disabled:opacity-60 ${FOCUS_RING} ${
                                    rowError ? 'border-(--color-danger-text)' : 'border-(--color-border)'
                                  }`}
                                />
                                {rowError && (
                                  <p
                                    id={`${commentId}-error`}
                                    role="alert"
                                    className="mt-1 text-xs text-(--color-danger-text)"
                                  >
                                    {rowError}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-col gap-2">
                                <button
                                  type="button"
                                  onClick={() => void reviewRequest(request.id, 'approved')}
                                  disabled={reviewingId !== null}
                                  className={`inline-flex w-full justify-center items-center gap-2 rounded-lg bg-(--color-accent) px-4 py-2 text-sm font-semibold text-(--color-accent-contrast) shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                                >
                                  {isBusy && <Spinner />}
                                  {isBusy ? 'Approving…' : 'Approve'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void reviewRequest(request.id, 'rejected')}
                                  disabled={reviewingId !== null}
                                  className={`inline-flex w-full justify-center items-center gap-2 rounded-lg border border-(--color-border) bg-(--color-surface) px-4 py-2 text-sm font-semibold text-(--color-danger-text) shadow-sm transition hover:bg-(--color-danger-bg) disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`}
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-(--color-border) bg-(--color-surface-secondary)/30 px-6 py-4">
                <p className="text-sm text-(--color-text-secondary)">
                  Page {safePage} of {totalPages} · {filteredRequests.length} requests
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className={`rounded-lg border border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-sm font-medium text-(--color-text) transition hover:bg-(--color-surface-secondary) disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                    className={`rounded-lg border border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-sm font-medium text-(--color-text) transition hover:bg-(--color-surface-secondary) disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}