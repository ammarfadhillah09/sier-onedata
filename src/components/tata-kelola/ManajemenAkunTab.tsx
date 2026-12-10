'use client';

/**
 * src/components/tata-kelola/ManajemenAkunTab.tsx
 *
 * Layar 3 — Tab "2. Manajemen Akun & Serah Terima PIC"
 * Layar 4 — Modal "Akun PIC Terdaftar & Link Aktivasi Siap"
 *
 * Endpoint yang dipakai (semua credentials: 'include'):
 *   GET   /api/users              → daftar akun
 *   POST  /api/users              → { full_name, email, role }
 *   PATCH /api/users/[id]         → { is_active: boolean }
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from 'react';
import {
  ACCOUNT_STATUS_META,
  API_ENDPOINTS,
  EMAIL_PATTERN,
  ROLE_META,
  ROLE_SELECT_ORDER,
  SIER_ID_PATTERN,
  apiGet,
  apiPatch,
  apiPost,
  buildActivationUrl,
  cn,
  copyToClipboard,
  deriveUsername,
  getAccountStatus,
  loadHandoverMap,
  loadSierIdMap,
  lookupSierId,
  normalizeUser,
  normalizeUserList,
  saveHandoverMap,
  saveSierIdMap,
  type AccountStatus,
  type CreateUserPayload,
  type CurrentUser,
  type HandoverMap,
  type SierIdMap,
  type UpdateUserStatusPayload,
  type User,
  type UserRole,
} from './types';

/* ========================================================================== */
/* IKON INLINE SVG                                                            */
/* ========================================================================== */

type IconProps = SVGProps<SVGSVGElement>;

function IconBase({ className, children, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0', className)}
      {...rest}
    >
      {children}
    </svg>
  );
}

function IconSearch(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4-4" />
    </IconBase>
  );
}

function IconLink(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />
    </IconBase>
  );
}

function IconCopy(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </IconBase>
  );
}

function IconCheck(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </IconBase>
  );
}

function IconCheckCircle(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </IconBase>
  );
}

function IconClose(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </IconBase>
  );
}

function IconLock(props: IconProps) {
  return (
    <IconBase {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </IconBase>
  );
}

function IconInfo(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </IconBase>
  );
}

function IconWarning(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 4l9 16H3l9-16z" />
      <path d="M12 10v4M12 17h.01" />
    </IconBase>
  );
}

function IconRefresh(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </IconBase>
  );
}

function IconEye(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </IconBase>
  );
}

function IconShield(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </IconBase>
  );
}

function IconChevronDown(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M6 9l6 6 6-6" />
    </IconBase>
  );
}

function IconUsers(props: IconProps) {
  return (
    <IconBase {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.8 3.5 5.7" />
    </IconBase>
  );
}

function IconSpinner({ className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn('h-4 w-4 shrink-0 animate-spin', className)}
      {...rest}
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ========================================================================== */
/* KONSTANTA GAYA                                                             */
/* ========================================================================== */

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

const SMALL_BUTTON =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 disabled:cursor-not-allowed disabled:opacity-60';

const INPUT_BASE =
  'w-full rounded-lg border bg-slate-50 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:outline-none focus:ring-2';

const INPUT_OK = 'border-slate-200 focus:border-[#0F3D75] focus:ring-[#0F3D75]/15';
const INPUT_ERROR = 'border-rose-300 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/15';

const USERNAME_PATTERN = /^[a-z0-9._-]+$/;

/* ========================================================================== */
/* TIPE LOKAL                                                                 */
/* ========================================================================== */

type StatusFilter = 'ALL' | AccountStatus;

const FILTER_OPTIONS: ReadonlyArray<{ key: StatusFilter; label: string }> = [
  { key: 'ALL', label: 'Semua' },
  { key: 'AKTIF', label: ACCOUNT_STATUS_META.AKTIF.filterLabel },
  { key: 'MENUNGGU_AKTIVASI', label: ACCOUNT_STATUS_META.MENUNGGU_AKTIVASI.filterLabel },
  { key: 'NONAKTIF', label: ACCOUNT_STATUS_META.NONAKTIF.filterLabel },
];

const STATUS_PRIORITY: Record<AccountStatus, number> = {
  MENUNGGU_AKTIVASI: 0,
  AKTIF: 1,
  NONAKTIF: 2,
};

interface DecoratedUser {
  user: User;
  status: AccountStatus;
  sierId: string | null;
  username: string;
}

interface ActivationTarget {
  user: User;
  sierId: string | null;
  username: string;
  replacedName: string | null;
  isNewRegistration: boolean;
}

type FormField = 'sierId' | 'fullName' | 'username' | 'email' | 'oldUser';
type FormErrors = Partial<Record<FormField, string>>;

interface ToastState {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

/* ========================================================================== */
/* HELPER LOKAL                                                               */
/* ========================================================================== */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Respons POST /api/users bisa berupa user langsung atau { user: {...} }. */
function extractCreatedUser(data: unknown): User | null {
  const direct = normalizeUser(data);
  if (direct) return direct;
  if (isRecord(data)) return normalizeUser(data.user);
  return null;
}

/** Cari token aktivasi pada berbagai bentuk respons yang wajar. */
function extractActivationToken(data: unknown): string | null {
  const sources: unknown[] = [data];
  if (isRecord(data) && isRecord(data.user)) sources.push(data.user);
  for (const source of sources) {
    if (!isRecord(source)) continue;
    for (const key of ['set_password_token', 'setPasswordToken', 'activation_token', 'token']) {
      const value = source[key];
      if (typeof value === 'string' && value.length > 0) return value;
    }
    const url = source.activation_url ?? source.activationUrl;
    if (typeof url === 'string') {
      try {
        const token = new URL(url, 'http://localhost').searchParams.get('token');
        if (token) return token;
      } catch {
        // abaikan URL tidak valid
      }
    }
  }
  return null;
}

function sortByName(a: User, b: User): number {
  return a.full_name.localeCompare(b.full_name, 'id');
}

/* ========================================================================== */
/* PERILAKU MODAL (Esc, kunci scroll, fokus awal)                             */
/* ========================================================================== */

function useModalBehavior(onClose: () => void, initialFocusRef?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    initialFocusRef?.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose, initialFocusRef]);
}

/* ========================================================================== */
/* KOMPONEN KECIL                                                             */
/* ========================================================================== */

function RoleBadge({ role }: { role: UserRole }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        meta.badgeClass,
      )}
      title={meta.accessLabel}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
      {meta.label}
    </span>
  );
}

function StatusBadge({ status }: { status: AccountStatus }) {
  const meta = ACCOUNT_STATUS_META[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        meta.badgeClass,
      )}
    >
      {status === 'NONAKTIF' ? (
        <IconLock className="h-3 w-3" />
      ) : (
        <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
      )}
      {meta.label}
    </span>
  );
}

function Field({
  label,
  htmlFor,
  optional,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  optional?: boolean;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline gap-1.5 text-sm font-medium text-slate-800">
        <span>{label}</span>
        {optional ? <span className="text-xs font-normal text-slate-400">(opsional)</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="mt-1.5 text-xs text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="mt-1.5 text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.tone === 'error' ? 6500 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6"
    >
      {toast ? (
        <div
          key={toast.id}
          className={cn(
            'pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lg',
            toast.tone === 'success' && 'border-emerald-200',
            toast.tone === 'info' && 'border-slate-200',
            toast.tone === 'error' && 'border-rose-200',
          )}
        >
          <span
            className={cn(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full',
              toast.tone === 'success' && 'bg-emerald-50 text-emerald-600',
              toast.tone === 'info' && 'bg-slate-100 text-slate-600',
              toast.tone === 'error' && 'bg-rose-50 text-rose-600',
            )}
          >
            {toast.tone === 'error' ? <IconWarning className="h-3.5 w-3.5" /> : <IconCheck className="h-3.5 w-3.5" />}
          </span>
          <p className="flex-1 leading-snug text-slate-700">{toast.message}</p>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup notifikasi"
          >
            <IconClose className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, index) => (
        <tr key={index} className="animate-pulse">
          <td className="px-5 py-4">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-2 h-4 w-36 rounded bg-slate-200" />
          </td>
          <td className="px-4 py-4">
            <div className="h-3 w-24 rounded bg-slate-200" />
            <div className="mt-2 h-3 w-40 rounded bg-slate-100" />
          </td>
          <td className="px-4 py-4">
            <div className="h-5 w-24 rounded-full bg-slate-200" />
          </td>
          <td className="px-4 py-4">
            <div className="h-5 w-20 rounded-full bg-slate-200" />
          </td>
          <td className="px-5 py-4">
            <div className="ml-auto h-7 w-24 rounded-lg bg-slate-200" />
          </td>
        </tr>
      ))}
    </>
  );
}

/* ========================================================================== */
/* LAYAR 4 — MODAL LINK AKTIVASI                                              */
/* ========================================================================== */

function ActivationLinkModal({
  target,
  onClose,
}: {
  target: ActivationTarget;
  onClose: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const linkId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useModalBehavior(onClose, closeButtonRef);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const token = target.user.set_password_token ?? null;
  const activationUrl = token ? buildActivationUrl(token) : '';
  const nameLine = target.sierId ? `${target.user.full_name} (${target.sierId})` : target.user.full_name;

  const handleCopy = async () => {
    if (!activationUrl) return;
    const ok = await copyToClipboard(activationUrl);
    setCopied(ok);
    setCopyFailed(!ok);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200"
      >
        <div className="flex-1 overflow-y-auto p-6">
          {/* Header */}
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
              <IconCheckCircle className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                Akun PIC Terdaftar &amp; Link Aktivasi Siap
              </h2>
              <p id={descId} className="mt-1 text-sm leading-relaxed text-slate-500">
                Tautan aktivasi sekali pakai telah disiapkan untuk{' '}
                <span className="font-mono text-[13px] break-all text-slate-800">{target.user.email}</span> dan
                berlaku selama 24 jam.
              </p>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
              aria-label="Tutup"
            >
              <IconClose className="h-4 w-4" />
            </button>
          </div>

          {/* Kartu ringkasan */}
          <dl className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-slate-500">Nama PIC</dt>
              <dd className="min-w-0 text-right font-semibold break-words text-slate-900">{nameLine}</dd>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-4">
              <dt className="shrink-0 text-slate-500">Username &amp; Role</dt>
              <dd className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                <span className="font-mono text-[13px] break-all text-slate-800">{target.username}</span>
                <span className="text-slate-400">•</span>
                <RoleBadge role={target.user.role} />
              </dd>
            </div>
            {target.replacedName ? (
              <div className="mt-2.5 flex items-start justify-between gap-4">
                <dt className="shrink-0 text-slate-500">Menggantikan</dt>
                <dd className="min-w-0 text-right break-words text-slate-700">
                  {target.replacedName} <span className="text-slate-400">(dinonaktifkan)</span>
                </dd>
              </div>
            ) : null}
            <div className="mt-3 flex items-center justify-between gap-4 border-t border-slate-200 pt-3">
              <dt className="shrink-0 text-slate-500">Status</dt>
              <dd>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Menunggu Aktivasi Mandiri
                </span>
              </dd>
            </div>
          </dl>

          {/* Tautan */}
          <div className="mt-5">
            <label htmlFor={linkId} className="mb-1.5 block text-sm font-medium text-slate-800">
              Tautan Aktivasi Sekali Pakai
            </label>
            {token ? (
              <input
                id={linkId}
                type="text"
                readOnly
                value={activationUrl}
                onFocus={(event) => event.currentTarget.select()}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs text-slate-800 focus:border-[#0F3D75] focus:outline-none focus:ring-2 focus:ring-[#0F3D75]/15"
              />
            ) : (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
                <IconWarning className="mt-px h-4 w-4 text-amber-600" />
                <span>
                  API tidak mengembalikan <code className="font-mono">set_password_token</code> untuk akun ini.
                  Pastikan GET /api/users menyertakan token untuk akun berstatus Menunggu Aktivasi.
                </span>
              </div>
            )}
            {copyFailed ? (
              <p className="mt-1.5 text-xs text-rose-600">
                Browser menolak akses clipboard. Klik kolom tautan, lalu salin manual (Ctrl+C).
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500">
                Bagikan hanya ke email korporat PIC. Tautan tidak berlaku setelah kata sandi dibuat.
              </p>
            )}
          </div>

          {/* Tombol */}
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!token}
              className={cn(PRIMARY_BUTTON, 'w-full', copied && 'bg-emerald-600 hover:bg-emerald-600')}
            >
              {copied ? <IconCheck className="h-4 w-4" /> : <IconCopy className="h-4 w-4" />}
              {copied ? 'Tersalin!' : 'Salin Tautan'}
            </button>
            {token ? (
              <a
                href={activationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(SECONDARY_BUTTON, 'w-full')}
              >
                Simulasikan Buka Link PIC →
              </a>
            ) : (
              <button type="button" disabled className={cn(SECONDARY_BUTTON, 'w-full')}>
                Simulasikan Buka Link PIC →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* DIALOG KONFIRMASI NONAKTIFKAN                                              */
/* ========================================================================== */

function ConfirmDeactivateDialog({
  user,
  busy,
  onCancel,
  onConfirm,
}: {
  user: User;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const safeCancel = useCallback(() => {
    if (!busy) onCancel();
  }, [busy, onCancel]);

  useModalBehavior(safeCancel, cancelRef);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) safeCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-slate-200"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 ring-1 ring-rose-200">
            <IconWarning className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-slate-900">
              Nonaktifkan akun {user.full_name}?
            </h2>
            <p id={descId} className="mt-1 text-sm leading-relaxed text-slate-500">
              PIC tidak dapat lagi masuk ke portal SIER-OneData. Seluruh riwayat Audit Log atas nama akun
              ini tetap tersimpan permanen, dan akun dapat diaktifkan kembali kapan saja.
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={safeCancel} disabled={busy} className={SECONDARY_BUTTON}>
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? <IconSpinner className="h-4 w-4" /> : null}
            {busy ? 'Menonaktifkan…' : 'Nonaktifkan Akun'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* LAYAR 3 — TAB MANAJEMEN AKUN & SERAH TERIMA PIC                            */
/* ========================================================================== */

export interface ManajemenAkunTabProps {
  /** Profil dari GET /api/auth/me — dipakai untuk melindungi akun sendiri. */
  currentUser?: CurrentUser | null;
}

export default function ManajemenAkunTab({ currentUser = null }: ManajemenAkunTabProps) {
  /* ----- Data akun ----- */
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  /* ----- Metadata UI lokal (SIER ID & riwayat handover) ----- */
  const [sierIdMap, setSierIdMap] = useState<SierIdMap>(() => loadSierIdMap());
  const [handoverMap, setHandoverMap] = useState<HandoverMap>(() => loadHandoverMap());

  /* ----- Form pendaftaran ----- */
  const [sierId, setSierId] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('BISNIS');
  const [handoverEnabled, setHandoverEnabled] = useState(false);
  const [oldUserId, setOldUserId] = useState('');
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  /* ----- Daftar & aksi ----- */
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [activationTarget, setActivationTarget] = useState<ActivationTarget | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<User | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const ids = {
    sierId: useId(),
    fullName: useId(),
    username: useId(),
    email: useId(),
    role: useId(),
    oldUser: useId(),
    handover: useId(),
    search: useId(),
  };

  const dismissToast = useCallback(() => setToast(null), []);
  const closeActivationModal = useCallback(() => setActivationTarget(null), []);
  const cancelConfirm = useCallback(() => setConfirmTarget(null), []);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  /* ----- Ambil daftar akun ----- */
  const fetchUsers = useCallback(async (signal?: AbortSignal): Promise<User[] | null> => {
    const result = await apiGet<unknown>(API_ENDPOINTS.users, signal);
    if (result.errorCode === 'ABORTED') return null;
    if (!result.ok) {
      setLoadError(result.errorMessage ?? 'Daftar akun PIC gagal dimuat.');
      setLoading(false);
      return null;
    }
    const list = normalizeUserList(result.data);
    setUsers(list);
    setLoadError(null);
    setLoading(false);
    return list;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchUsers(controller.signal);
    return () => controller.abort();
  }, [fetchUsers]);

  useEffect(() => {
    if (!copiedUserId) return;
    const timer = window.setTimeout(() => setCopiedUserId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedUserId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchUsers();
    setRefreshing(false);
  };

  const commitSierIdMap = (next: SierIdMap) => {
    setSierIdMap(next);
    saveSierIdMap(next);
  };

  const commitHandoverMap = (next: HandoverMap) => {
    setHandoverMap(next);
    saveHandoverMap(next);
  };

  /* ----- Data turunan ----- */
  const decorated = useMemo<DecoratedUser[]>(
    () =>
      users
        .map((user) => ({
          user,
          status: getAccountStatus(user),
          sierId: lookupSierId(sierIdMap, user),
          username: deriveUsername(user.email),
        }))
        .sort((a, b) => STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status]),
    [users, sierIdMap],
  );

  const counts = useMemo<Record<StatusFilter, number>>(() => {
    const result: Record<StatusFilter, number> = {
      ALL: decorated.length,
      AKTIF: 0,
      MENUNGGU_AKTIVASI: 0,
      NONAKTIF: 0,
    };
    for (const item of decorated) result[item.status] += 1;
    return result;
  }, [decorated]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return decorated.filter((item) => {
      if (filter !== 'ALL' && item.status !== filter) return false;
      if (!query) return true;
      return [item.sierId ?? '', item.user.full_name, item.user.email, item.username].some((value) =>
        value.toLowerCase().includes(query),
      );
    });
  }, [decorated, filter, search]);

  const handoverCandidates = useMemo(
    () => users.filter((user) => user.is_active && user.id !== currentUser?.id),
    [users, currentUser?.id],
  );
  const sameRoleCandidates = useMemo(
    () => handoverCandidates.filter((user) => user.role === role).sort(sortByName),
    [handoverCandidates, role],
  );
  const otherRoleCandidates = useMemo(
    () => handoverCandidates.filter((user) => user.role !== role).sort(sortByName),
    [handoverCandidates, role],
  );
  const selectedOldUser = handoverCandidates.find((user) => user.id === oldUserId) ?? null;

  const candidateLabel = (user: User) => {
    const sid = lookupSierId(sierIdMap, user);
    return `${user.full_name} (${sid ?? user.email} - ${ROLE_META[user.role].label})`;
  };

  /* ----- Handler form ----- */
  const clearFieldError = (field: FormField) => {
    if (formErrors[field]) setFormErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (!usernameEdited) setUsername(deriveUsername(value));
    clearFieldError('email');
  };

  const handleUsernameChange = (value: string) => {
    const cleaned = value.toLowerCase().replace(/\s+/g, '');
    setUsername(cleaned);
    setUsernameEdited(cleaned.length > 0);
    clearFieldError('username');
  };

  const handleRoleChange = (value: UserRole) => {
    setRole(value);
    if (!handoverEnabled) return;
    const current = handoverCandidates.find((user) => user.id === oldUserId);
    if (!current || current.role !== value) {
      const fallback = handoverCandidates.filter((user) => user.role === value).sort(sortByName)[0];
      if (fallback) setOldUserId(fallback.id);
    }
  };

  const handleToggleHandover = () => {
    const next = !handoverEnabled;
    setHandoverEnabled(next);
    clearFieldError('oldUser');
    if (next && !oldUserId) {
      setOldUserId(sameRoleCandidates[0]?.id ?? '');
    }
    if (!next) setOldUserId('');
  };

  const resetForm = () => {
    setSierId('');
    setFullName('');
    setUsername('');
    setUsernameEdited(false);
    setEmail('');
    setRole('BISNIS');
    setHandoverEnabled(false);
    setOldUserId('');
    setFormErrors({});
  };

  const validateForm = (): FormErrors => {
    const errors: FormErrors = {};
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedSierId = sierId.trim().toUpperCase();

    if (normalizedSierId && !SIER_ID_PATTERN.test(normalizedSierId)) {
      errors.sierId = 'Format SIER ID: SIER-2026-089.';
    } else if (
      normalizedSierId &&
      Object.entries(sierIdMap).some(
        ([key, value]) => value === normalizedSierId && key !== normalizedEmail && key.includes('@'),
      )
    ) {
      errors.sierId = 'SIER ID ini sudah tercatat untuk PIC lain.';
    }

    if (fullName.trim().length < 3) errors.fullName = 'Isi nama lengkap PIC (minimal 3 karakter).';

    if (username && !USERNAME_PATTERN.test(username)) {
      errors.username = 'Gunakan huruf kecil, angka, titik, strip, atau garis bawah.';
    }

    if (!normalizedEmail) {
      errors.email = 'Isi email korporat PIC.';
    } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
      errors.email = 'Format email tidak valid (contoh: sari.aset@sier.id).';
    } else if (users.some((user) => user.email.toLowerCase() === normalizedEmail)) {
      errors.email = 'Email ini sudah terdaftar sebagai akun PIC.';
    }

    if (handoverEnabled && !selectedOldUser) errors.oldUser = 'Pilih PIC lama yang digantikan.';
    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const errors = validateForm();
    setFormErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setSubmitting(true);
    setSubmitError(null);

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedSierId = sierId.trim().toUpperCase();
    const displayUsername = username.trim() || deriveUsername(normalizedEmail);
    const payload: CreateUserPayload = {
      full_name: fullName.trim(),
      email: normalizedEmail,
      role,
    };

    // 1) Daftarkan akun baru (payload inti yang aman)
    const created = await apiPost<unknown>(API_ENDPOINTS.users, payload);
    if (!created.ok) {
      setSubmitError(created.errorMessage ?? 'Akun PIC gagal didaftarkan.');
      setSubmitting(false);
      return;
    }
    const createdUser = extractCreatedUser(created.data);
    const tokenFromResponse = extractActivationToken(created.data);

    // 2) Serah terima: nonaktifkan PIC lama bila mode handover aktif
    const oldUser = handoverEnabled ? selectedOldUser : null;
    let handoverError: string | null = null;
    if (oldUser) {
      const body: UpdateUserStatusPayload = { is_active: false };
      const patched = await apiPatch<unknown>(API_ENDPOINTS.userById(oldUser.id), body);
      if (patched.ok) {
        commitHandoverMap({
          ...handoverMap,
          [oldUser.id]: {
            replacedByEmail: normalizedEmail,
            replacedByName: payload.full_name,
            replacedBySierId: normalizedSierId || null,
            at: new Date().toISOString(),
          },
        });
      } else {
        handoverError = patched.errorMessage ?? 'Akun PIC lama gagal dinonaktifkan.';
      }
    }

    // 3) Muat ulang daftar akun
    const refreshed = await fetchUsers();
    const fromList = refreshed?.find((user) => user.email.toLowerCase() === normalizedEmail) ?? null;
    const finalUser: User = fromList ??
      createdUser ?? {
        id: `pending-${normalizedEmail}`,
        email: normalizedEmail,
        full_name: payload.full_name,
        role,
        is_active: false,
        set_password_token: null,
      };
    const token = finalUser.set_password_token ?? tokenFromResponse ?? null;

    // 4) Simpan SIER ID sebagai metadata UI (berdasarkan email & id)
    if (normalizedSierId) {
      commitSierIdMap({
        ...sierIdMap,
        [normalizedEmail]: normalizedSierId,
        [finalUser.id]: normalizedSierId,
      });
    }

    // 5) Buka Layar 4
    setActivationTarget({
      user: { ...finalUser, set_password_token: token },
      sierId: normalizedSierId || null,
      username: displayUsername,
      replacedName: oldUser && !handoverError ? oldUser.full_name : null,
      isNewRegistration: true,
    });
    resetForm();
    setSubmitting(false);

    if (handoverError) {
      showToast(
        `Akun ${payload.full_name} terdaftar, tetapi akun ${oldUser?.full_name ?? 'PIC lama'} belum dinonaktifkan: ${handoverError}`,
        'error',
      );
    } else if (oldUser) {
      showToast(`Akun ${payload.full_name} terdaftar dan akun ${oldUser.full_name} telah dinonaktifkan.`);
    } else {
      showToast(`Akun ${payload.full_name} terdaftar. Link aktivasi siap dibagikan.`);
    }
  };

  /* ----- Aksi tabel ----- */
  const handleCopyLink = async (user: User) => {
    if (!user.set_password_token) return;
    const ok = await copyToClipboard(buildActivationUrl(user.set_password_token));
    if (ok) {
      setCopiedUserId(user.id);
    } else {
      showToast('Browser menolak akses clipboard. Buka detail link untuk menyalin manual.', 'error');
    }
  };

  const openActivationDetail = (item: DecoratedUser) => {
    setActivationTarget({
      user: item.user,
      sierId: item.sierId,
      username: item.username,
      replacedName: null,
      isNewRegistration: false,
    });
  };

  const handleConfirmDeactivate = async () => {
    if (!confirmTarget) return;
    const target = confirmTarget;
    setBusyUserId(target.id);
    const body: UpdateUserStatusPayload = { is_active: false };
    const result = await apiPatch<unknown>(API_ENDPOINTS.userById(target.id), body);
    if (result.ok) {
      await fetchUsers();
      showToast(`Akun ${target.full_name} dinonaktifkan. Riwayat Audit Log tetap tersimpan.`);
    } else {
      showToast(result.errorMessage ?? `Akun ${target.full_name} gagal dinonaktifkan.`, 'error');
    }
    setBusyUserId(null);
    setConfirmTarget(null);
  };

  const handleActivate = async (user: User) => {
    setBusyUserId(user.id);
    const body: UpdateUserStatusPayload = { is_active: true };
    const result = await apiPatch<unknown>(API_ENDPOINTS.userById(user.id), body);
    if (result.ok) {
      if (handoverMap[user.id]) {
        const next: HandoverMap = { ...handoverMap };
        delete next[user.id];
        commitHandoverMap(next);
      }
      await fetchUsers();
      showToast(`Akun ${user.full_name} diaktifkan kembali.`);
    } else {
      showToast(result.errorMessage ?? `Akun ${user.full_name} gagal diaktifkan.`, 'error');
    }
    setBusyUserId(null);
  };

  const renderActions = (item: DecoratedUser) => {
    const { user, status } = item;
    const isBusy = busyUserId === user.id;
    const isSelf = currentUser?.id === user.id;

    if (status === 'MENUNGGU_AKTIVASI') {
      const hasToken = Boolean(user.set_password_token);
      return (
        <div className="flex items-center justify-end gap-1.5">
          {hasToken ? (
            <button
              type="button"
              onClick={() => void handleCopyLink(user)}
              className={cn(SMALL_BUTTON, copiedUserId === user.id && 'border-emerald-200 text-emerald-700')}
            >
              {copiedUserId === user.id ? <IconCheck className="h-3.5 w-3.5" /> : null}
              {copiedUserId === user.id ? 'Tersalin!' : 'Salin Link'}
            </button>
          ) : (
            <span className="text-xs text-slate-400">Token belum tersedia</span>
          )}
          <button
            type="button"
            onClick={() => openActivationDetail(item)}
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30"
            aria-label={`Lihat detail link aktivasi ${user.full_name}`}
            title="Lihat detail link aktivasi"
          >
            <IconEye className="h-3.5 w-3.5" />
          </button>
        </div>
      );
    }

    if (status === 'AKTIF') {
      if (user.role === 'IT_ADMIN' || isSelf) {
        return (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {isSelf ? (
              <span className="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#0F3D75] ring-1 ring-inset ring-blue-200">
                Akun Anda
              </span>
            ) : null}
            {user.role === 'IT_ADMIN' ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
                <IconShield className="h-3 w-3" />
                Super Admin
              </span>
            ) : null}
          </div>
        );
      }
      return (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setConfirmTarget(user)}
            disabled={isBusy}
            className={cn(SMALL_BUTTON, 'hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700')}
          >
            {isBusy ? <IconSpinner className="h-3.5 w-3.5" /> : null}
            Nonaktifkan
          </button>
        </div>
      );
    }

    const handover = handoverMap[user.id];
    return (
      <div className="flex flex-col items-end gap-1.5">
        {handover ? (
          <span
            className="max-w-[180px] truncate text-xs text-slate-500"
            title={`Digantikan ${handover.replacedByName} (${handover.replacedByEmail})`}
          >
            Digantikan {handover.replacedBySierId ?? handover.replacedByName}
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => void handleActivate(user)}
          disabled={isBusy}
          className={cn(SMALL_BUTTON, 'px-2.5 py-1 text-[11px] hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700')}
        >
          {isBusy ? <IconSpinner className="h-3 w-3" /> : null}
          Aktifkan
        </button>
      </div>
    );
  };

  const hasFilter = filter !== 'ALL' || search.trim().length > 0;

  /* ========================================================================== */
  /* RENDER                                                                     */
  /* ========================================================================== */

  return (
    <>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* ===== Panel kiri: Form pendaftaran ===== */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:col-span-5 xl:self-start">
          <h2 className="text-lg font-semibold text-slate-900">
            Daftarkan Akun PIC Baru &amp; Kirim Link Aktivasi
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">
            Sistem akan menghasilkan tautan aktivasi sekali pakai ke email korporat agar PIC mengatur kata
            sandi secara mandiri.
          </p>

          <hr className="my-5 border-slate-200" />

          <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
            <Field
              label="SIER ID (Nomor Induk Pegawai)"
              htmlFor={ids.sierId}
              optional
              error={formErrors.sierId}
            >
              <input
                id={ids.sierId}
                type="text"
                value={sierId}
                onChange={(event) => {
                  setSierId(event.target.value.toUpperCase());
                  clearFieldError('sierId');
                }}
                placeholder="SIER-2026-089"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(formErrors.sierId)}
                aria-describedby={formErrors.sierId ? `${ids.sierId}-error` : undefined}
                className={cn(INPUT_BASE, formErrors.sierId ? INPUT_ERROR : INPUT_OK, 'font-mono text-[13px]')}
              />
            </Field>

            <Field label="Nama Lengkap PIC" htmlFor={ids.fullName} error={formErrors.fullName}>
              <input
                id={ids.fullName}
                type="text"
                value={fullName}
                onChange={(event) => {
                  setFullName(event.target.value);
                  clearFieldError('fullName');
                }}
                placeholder="Sari Indah Permata"
                autoComplete="off"
                aria-invalid={Boolean(formErrors.fullName)}
                aria-describedby={formErrors.fullName ? `${ids.fullName}-error` : undefined}
                className={cn(INPUT_BASE, formErrors.fullName ? INPUT_ERROR : INPUT_OK)}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Username Korporat"
                htmlFor={ids.username}
                error={formErrors.username}
                hint={
                  usernameEdited && email.includes('@') && username !== deriveUsername(email)
                    ? 'Berbeda dari email. Tabel tetap menampilkan username dari email.'
                    : undefined
                }
              >
                <input
                  id={ids.username}
                  type="text"
                  value={username}
                  onChange={(event) => handleUsernameChange(event.target.value)}
                  placeholder="sari.aset"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(formErrors.username)}
                  className={cn(INPUT_BASE, formErrors.username ? INPUT_ERROR : INPUT_OK, 'font-mono text-[13px]')}
                />
              </Field>

              <Field label="Email Korporat PIC" htmlFor={ids.email} error={formErrors.email}>
                <input
                  id={ids.email}
                  type="email"
                  inputMode="email"
                  value={email}
                  onChange={(event) => handleEmailChange(event.target.value)}
                  placeholder="sari.aset@sier.id"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(formErrors.email)}
                  aria-describedby={formErrors.email ? `${ids.email}-error` : undefined}
                  className={cn(INPUT_BASE, formErrors.email ? INPUT_ERROR : INPUT_OK, 'font-mono text-[13px]')}
                />
              </Field>
            </div>

            <Field label="Role Divisi (RBAC)" htmlFor={ids.role}>
              <div className="relative">
                <select
                  id={ids.role}
                  value={role}
                  onChange={(event) => handleRoleChange(event.target.value as UserRole)}
                  className={cn(INPUT_BASE, INPUT_OK, 'appearance-none truncate pr-9')}
                >
                  {ROLE_SELECT_ORDER.map((value) => (
                    <option key={value} value={value}>
                      {ROLE_META[value].optionLabel}
                    </option>
                  ))}
                </select>
                <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500" />
              </div>
            </Field>

            {/* Mode Serah Terima PIC */}
            <div
              className={cn(
                'rounded-xl border p-4 transition-colors',
                handoverEnabled ? 'border-[#0F3D75]/25 bg-blue-50/30' : 'border-slate-200 bg-slate-50/60',
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={ids.handover} className="text-sm font-semibold text-slate-800">
                  Mode Serah Terima PIC (Handover)
                </label>
                <button
                  id={ids.handover}
                  type="button"
                  role="switch"
                  aria-checked={handoverEnabled}
                  onClick={handleToggleHandover}
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2',
                    handoverEnabled ? 'bg-[#0F3D75]' : 'bg-slate-300',
                  )}
                >
                  <span className="sr-only">Aktifkan mode serah terima PIC</span>
                  <span
                    className={cn(
                      'inline-block h-5 w-5 rounded-full bg-white shadow transition-transform',
                      handoverEnabled ? 'translate-x-5' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>

              {handoverEnabled ? (
                <div className="mt-3 space-y-3">
                  <div>
                    <label htmlFor={ids.oldUser} className="mb-1.5 block text-xs font-medium text-slate-600">
                      Gantikan PIC Lama
                    </label>
                    <div className="relative">
                      <select
                        id={ids.oldUser}
                        value={oldUserId}
                        onChange={(event) => {
                          setOldUserId(event.target.value);
                          clearFieldError('oldUser');
                        }}
                        disabled={handoverCandidates.length === 0}
                        aria-invalid={Boolean(formErrors.oldUser)}
                        className={cn(
                          INPUT_BASE,
                          formErrors.oldUser ? INPUT_ERROR : INPUT_OK,
                          'appearance-none truncate bg-white pr-9 disabled:cursor-not-allowed disabled:text-slate-400',
                        )}
                      >
                        <option value="">
                          {handoverCandidates.length === 0 ? 'Belum ada akun aktif lain' : 'Pilih PIC yang digantikan'}
                        </option>
                        {sameRoleCandidates.length > 0 ? (
                          <optgroup label={`Role sama (${ROLE_META[role].label})`}>
                            {sameRoleCandidates.map((user) => (
                              <option key={user.id} value={user.id}>
                                {candidateLabel(user)}
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                        {otherRoleCandidates.length > 0 ? (
                          <optgroup label="Role lain">
                            {otherRoleCandidates.map((user) => (
                              <option key={user.id} value={user.id}>
                                {candidateLabel(user)}
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                      </select>
                      <IconChevronDown className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-slate-500" />
                    </div>
                    {formErrors.oldUser ? (
                      <p className="mt-1.5 text-xs text-rose-600">{formErrors.oldUser}</p>
                    ) : null}
                  </div>

                  <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
                    <IconInfo className="mt-px h-4 w-4 text-amber-600" />
                    <p>
                      {selectedOldUser
                        ? `Akun ${selectedOldUser.full_name} akan dinonaktifkan pada proses serah terima. `
                        : 'Akun PIC lama akan dinonaktifkan pada proses serah terima. '}
                      Seluruh riwayat Audit Log tetap terjaga permanen.
                    </p>
                  </div>
                </div>
              ) : null}
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              >
                <IconWarning className="mt-0.5 h-4 w-4 text-rose-600" />
                <p>{submitError}</p>
              </div>
            ) : null}

            <button type="submit" disabled={submitting} className={cn(PRIMARY_BUTTON, 'w-full py-3')}>
              {submitting ? <IconSpinner className="h-4 w-4" /> : <IconLink className="h-4 w-4" />}
              {submitting ? 'Mendaftarkan akun…' : 'Daftarkan & Generate Link Aktivasi'}
            </button>
          </form>
        </section>

        {/* ===== Panel kanan: Daftar akun ===== */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-7 xl:self-start">
          <div className="space-y-4 px-5 pt-5 pb-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900">
                  Daftar Akun PIC Terdaftar ({loading ? '…' : users.length} Pengguna)
                </h2>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing || loading}
                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 disabled:opacity-50"
                  aria-label="Muat ulang daftar akun"
                  title="Muat ulang daftar akun"
                >
                  <IconRefresh className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                </button>
              </div>
              <div className="relative w-full sm:w-64">
                <label htmlFor={ids.search} className="sr-only">
                  Cari akun PIC
                </label>
                <IconSearch className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <input
                  id={ids.search}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari SIER ID, nama, atau email..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#0F3D75] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F3D75]/15"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status akun">
              {FILTER_OPTIONS.map((option) => {
                const active = filter === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setFilter(option.key)}
                    aria-pressed={active}
                    className={cn(
                      'whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30',
                      active
                        ? 'bg-[#0F3D75] text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {option.label} ({loading ? '…' : counts[option.key]})
                  </button>
                );
              })}
            </div>

            {loadError ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2">
                  <IconWarning className="mt-0.5 h-4 w-4 text-rose-600" />
                  <div>
                    <p className="font-semibold">Daftar akun PIC gagal dimuat dari GET /api/users.</p>
                    <p className="mt-0.5 text-rose-700">{loadError}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={refreshing}
                  className={cn(SMALL_BUTTON, 'shrink-0 border-rose-200 text-rose-700 hover:bg-rose-100')}
                >
                  {refreshing ? <IconSpinner className="h-3.5 w-3.5" /> : <IconRefresh className="h-3.5 w-3.5" />}
                  Coba lagi
                </button>
              </div>
            ) : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th scope="col" className="px-5 py-3 font-medium sm:px-6">
                    SIER ID &amp; Nama PIC
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Username &amp; Email
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Role Divisi
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status Akun
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium sm:px-6">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <SkeletonRows />
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                          <IconUsers className="h-5 w-5" />
                        </span>
                        {users.length === 0 ? (
                          <>
                            <p className="mt-3 font-semibold text-slate-800">
                              {loadError ? 'Data akun belum dapat ditampilkan' : 'Belum ada akun PIC terdaftar'}
                            </p>
                            <p className="mt-1 text-sm text-slate-500">
                              {loadError
                                ? 'Periksa koneksi atau sesi login, lalu klik Coba lagi.'
                                : 'Daftarkan PIC pertama melalui formulir Daftarkan Akun PIC Baru.'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="mt-3 font-semibold text-slate-800">Tidak ada akun yang cocok</p>
                            <p className="mt-1 text-sm text-slate-500">
                              Ubah kata kunci pencarian atau pilih filter status lain.
                            </p>
                            {hasFilter ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearch('');
                                  setFilter('ALL');
                                }}
                                className={cn(SMALL_BUTTON, 'mt-4')}
                              >
                                Tampilkan semua akun
                              </button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => {
                    const { user, status, sierId: itemSierId, username: itemUsername } = item;
                    return (
                      <tr
                        key={user.id}
                        className={cn(
                          'align-middle transition-colors',
                          status === 'MENUNGGU_AKTIVASI' && 'bg-amber-50/40',
                          status === 'NONAKTIF' && 'bg-slate-50/80',
                          status === 'AKTIF' && 'hover:bg-slate-50/50',
                        )}
                      >
                        <td className="px-5 py-3.5 sm:px-6">
                          <p
                            className={cn(
                              'font-mono text-xs',
                              itemSierId
                                ? status === 'MENUNGGU_AKTIVASI'
                                  ? 'text-[#0F3D75]'
                                  : 'text-slate-500'
                                : 'text-slate-400 italic',
                            )}
                          >
                            {itemSierId ?? 'SIER ID belum dicatat'}
                          </p>
                          <p
                            className={cn(
                              'mt-0.5 font-semibold break-words',
                              status === 'NONAKTIF' ? 'text-slate-600' : 'text-slate-900',
                            )}
                          >
                            {user.full_name}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-mono text-[13px] break-all text-slate-800">{itemUsername}</p>
                          <p className="mt-0.5 text-xs break-all text-slate-500">{user.email}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <RoleBadge role={user.role} />
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={status} />
                        </td>
                        <td className="px-5 py-3.5 sm:px-6">{renderActions(item)}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && users.length > 0 ? (
            <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500 sm:px-6">
              Menampilkan {filtered.length} dari {users.length} akun PIC. SIER ID adalah metadata tampilan yang
              tersimpan di browser ini.
            </div>
          ) : null}
        </section>
      </div>

      {activationTarget ? (
        <ActivationLinkModal target={activationTarget} onClose={closeActivationModal} />
      ) : null}

      {confirmTarget ? (
        <ConfirmDeactivateDialog
          user={confirmTarget}
          busy={busyUserId === confirmTarget.id}
          onCancel={cancelConfirm}
          onConfirm={() => void handleConfirmDeactivate()}
        />
      ) : null}

      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  );
}
