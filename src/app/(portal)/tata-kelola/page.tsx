'use client';

/**
 * src/app/(portal)/tata-kelola/page.tsx
 *
 * Halaman Tata Kelola Teknis & Standarisasi Sistem (Divisi IT / IT_ADMIN).
 * Dirender di dalam AppShell (sidebar & topbar sudah disediakan layout portal).
 */

import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type SVGProps,
} from 'react';
import KamusDataTab from '@/components/tata-kelola/KamusDataTab';
import ManajemenAkunTab from '@/components/tata-kelola/ManajemenAkunTab';
import RestApiGatewayTab from '@/components/tata-kelola/RestApiGatewayTab';
import {
  API_ENDPOINTS,
  ROLE_META,
  apiGet,
  cn,
  normalizeCurrentUser,
  type CurrentUser,
  type GatewayEndpointId,
} from '@/components/tata-kelola/types';

/** Sesuaikan jika rute halaman masuk berbeda. */
const LOGIN_PATH = '/login';
const DASHBOARD_PATH = '/dashboard';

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

function IconShieldLock(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
      <rect x="9.5" y="11" width="5" height="4" rx="1" />
      <path d="M10.5 11v-1a1.5 1.5 0 0 1 3 0v1" />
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

function IconArrowLeft(props: IconProps) {
  return (
    <IconBase {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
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

/* ========================================================================== */
/* TIPE & KONSTANTA                                                           */
/* ========================================================================== */

type TabKey = 'kamus' | 'akun' | 'gateway';

const TABS: ReadonlyArray<{ key: TabKey; label: string }> = [
  { key: 'kamus', label: '1. Aturan Kamus Data' },
  { key: 'akun', label: '2. Manajemen Akun & Serah Terima PIC' },
  { key: 'gateway', label: '3. REST API Gateway (JSON)' },
];

type AuthState =
  | { status: 'loading' }
  | { status: 'ready'; user: CurrentUser }
  | { status: 'unauthenticated' }
  | { status: 'error'; message: string };

const PRIMARY_LINK =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F3D75] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0B2E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/40 focus-visible:ring-offset-2';

const SECONDARY_LINK =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2';

/* ========================================================================== */
/* KOMPONEN STATUS HALAMAN                                                    */
/* ========================================================================== */

function PageHeaderText() {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Tata Kelola Teknis &amp; Standarisasi Sistem
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Pengaturan aturan validasi Kamus Data, manajemen akun PIC RBAC, dan integrasi REST API ke SIER-09.
      </p>
    </>
  );
}

function LoadingState() {
  return (
    <div className="flex min-h-full flex-col" aria-busy="true" aria-live="polite">
      <header className="border-b border-slate-200 bg-white px-4 pt-6 sm:px-6 lg:px-8">
        <PageHeaderText />
        <div className="mt-5 flex gap-6 pb-3">
          {TABS.map((tab) => (
            <div key={tab.key} className="h-4 w-40 animate-pulse rounded bg-slate-200" />
          ))}
        </div>
      </header>
      <div className="flex-1 bg-slate-50/50 px-4 py-6 sm:px-6 lg:px-8">
        <span className="sr-only">Memeriksa hak akses akun…</span>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-7" />
          <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white xl:col-span-5" />
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  tone,
  title,
  children,
  actions,
}: {
  tone: 'warning' | 'error';
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="flex min-h-full items-center justify-center bg-slate-50/50 px-4 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <span
          className={cn(
            'mx-auto flex h-12 w-12 items-center justify-center rounded-full ring-1',
            tone === 'warning' ? 'bg-amber-50 text-amber-600 ring-amber-200' : 'bg-rose-50 text-rose-600 ring-rose-200',
          )}
        >
          {tone === 'warning' ? <IconShieldLock className="h-6 w-6" /> : <IconWarning className="h-6 w-6" />}
        </span>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">{title}</h1>
        <div className="mt-2 text-sm leading-relaxed text-slate-600">{children}</div>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">{actions}</div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/* HALAMAN                                                                    */
/* ========================================================================== */

export default function TataKelolaPage() {
  const baseId = useId();
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [activeTab, setActiveTab] = useState<TabKey>('kamus');
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<TabKey>>(() => new Set<TabKey>(['kamus']));
  const [gatewayEndpoint, setGatewayEndpoint] = useState<GatewayEndpointId>('locations');
  const tabRefs = useRef<Record<TabKey, HTMLButtonElement | null>>({
    kamus: null,
    akun: null,
    gateway: null,
  });
  const tabsTopRef = useRef<HTMLDivElement>(null);

  /* ----- Profil & RBAC ----- */
  const loadProfile = useCallback(async (signal?: AbortSignal) => {
    const result = await apiGet<unknown>(API_ENDPOINTS.authMe, signal);
    if (result.errorCode === 'ABORTED') return;
    if (result.status === 401) {
      setAuth({ status: 'unauthenticated' });
      return;
    }
    if (!result.ok) {
      setAuth({ status: 'error', message: result.errorMessage ?? 'Profil pengguna gagal dimuat.' });
      return;
    }
    const user = normalizeCurrentUser(result.data);
    if (!user) {
      setAuth({
        status: 'error',
        message: 'Respons GET /api/auth/me tidak memuat id, email, dan role yang valid.',
      });
      return;
    }
    setAuth({ status: 'ready', user });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadProfile(controller.signal);
    return () => controller.abort();
  }, [loadProfile]);

  const retryProfile = () => {
    setAuth({ status: 'loading' });
    void loadProfile();
  };

  /* ----- Navigasi tab ----- */
  const activateTab = (key: TabKey, focus = false) => {
    setActiveTab(key);
    setVisitedTabs((prev) => (prev.has(key) ? prev : new Set<TabKey>([...prev, key])));
    if (focus) tabRefs.current[key]?.focus();
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((tab) => tab.key === activeTab);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    activateTab(TABS[nextIndex].key, true);
  };

  const openGatewayTab = useCallback((endpointId: GatewayEndpointId) => {
    setGatewayEndpoint(endpointId);
    setActiveTab('gateway');
    setVisitedTabs((prev) => (prev.has('gateway') ? prev : new Set<TabKey>([...prev, 'gateway'])));
    tabsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  /* ----- Status halaman ----- */
  if (auth.status === 'loading') return <LoadingState />;

  if (auth.status === 'unauthenticated') {
    return (
      <StatusCard
        tone="error"
        title="Sesi Anda telah berakhir"
        actions={
          <Link href={LOGIN_PATH} className={PRIMARY_LINK}>
            Masuk Kembali ke Portal
          </Link>
        }
      >
        Silakan masuk kembali dengan akun Divisi IT untuk membuka halaman Tata Kelola Teknis.
      </StatusCard>
    );
  }

  if (auth.status === 'error') {
    return (
      <StatusCard
        tone="error"
        title="Hak akses belum dapat diperiksa"
        actions={
          <>
            <button type="button" onClick={retryProfile} className={PRIMARY_LINK}>
              <IconRefresh className="h-4 w-4" />
              Coba Lagi
            </button>
            <Link href={DASHBOARD_PATH} className={SECONDARY_LINK}>
              Kembali ke Dashboard
            </Link>
          </>
        }
      >
        {auth.message}
      </StatusCard>
    );
  }

  const currentUser = auth.user;

  if (currentUser.role !== 'IT_ADMIN') {
    const roleMeta = ROLE_META[currentUser.role];
    return (
      <StatusCard
        tone="warning"
        title="Akses terbatas untuk Divisi IT"
        actions={
          <Link href={DASHBOARD_PATH} className={PRIMARY_LINK}>
            <IconArrowLeft className="h-4 w-4" />
            Kembali ke Dashboard
          </Link>
        }
      >
        <p>
          Halaman Tata Kelola Teknis &amp; Standarisasi Sistem hanya dapat dibuka oleh akun{' '}
          <span className="font-semibold text-slate-800">IT_ADMIN</span>. Akun{' '}
          <span className="font-semibold text-slate-800">{currentUser.full_name}</span> terdaftar sebagai{' '}
          {roleMeta.label} ({roleMeta.accessLabel}).
        </p>
        <p className="mt-2 text-slate-500">
          Butuh perubahan hak akses? Hubungi Administrator Divisi IT.
        </p>
      </StatusCard>
    );
  }

  /* ----- Halaman utama (IT_ADMIN) ----- */
  return (
    <div className="flex min-h-full flex-col">
      <header ref={tabsTopRef} className="scroll-mt-4 border-b border-slate-200 bg-white px-4 pt-6 sm:px-6 lg:px-8">
        <PageHeaderText />
        <div
          role="tablist"
          aria-label="Bagian Tata Kelola Teknis"
          onKeyDown={handleTabKeyDown}
          className="-mb-px mt-5 flex gap-6 overflow-x-auto"
        >
          {TABS.map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                ref={(node) => {
                  tabRefs.current[tab.key] = node;
                }}
                id={`${baseId}-tab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${tab.key}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => activateTab(tab.key)}
                className={cn(
                  'shrink-0 whitespace-nowrap border-b-2 pb-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F3D75]/30 focus-visible:ring-offset-2',
                  selected
                    ? 'border-[#0F3D75] text-[#0F3D75]'
                    : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <div className="flex-1 bg-slate-50/50 px-4 py-6 sm:px-6 lg:px-8">
        {TABS.map((tab) => {
          if (!visitedTabs.has(tab.key)) return null;
          return (
            <div
              key={tab.key}
              id={`${baseId}-panel-${tab.key}`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${tab.key}`}
              hidden={activeTab !== tab.key}
              tabIndex={0}
              className="focus-visible:outline-none"
            >
              {tab.key === 'kamus' ? (
                <KamusDataTab currentUser={currentUser} onOpenGatewayTab={openGatewayTab} />
              ) : tab.key === 'akun' ? (
                <ManajemenAkunTab currentUser={currentUser} />
              ) : (
                <RestApiGatewayTab
                  selectedEndpoint={gatewayEndpoint}
                  onSelectEndpoint={setGatewayEndpoint}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
