import { lazy, Suspense, useEffect, useState } from 'react';
import {
  HashRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { applyTheme, ProgramProvider, useProgram, useSettings } from './context';
import { Icon, Toaster } from '../ui/ui';
import { UpdatePrompt } from './UpdatePrompt';
import { ErrorBoundary } from './ErrorBoundary';
import { InstallGuide } from './InstallGuide';
import { TopChrome } from './TopChrome';
import { Onboarding } from '../features/onboarding/Onboarding';
import { Hoy } from '../features/hoy/Hoy';
import { QuickSheet, type QuickKind } from '../features/registro/QuickSheet';
import {
  ResumeSessionBanner,
  StartChosenSession,
  StartSinEquipoSession,
  StartTodaySession,
} from '../features/entreno/StartSession';
import { ensureMealTemplates } from '../data/repo';

const Plan = lazy(() => import('../features/plan/Plan'));
const SessionScreen = lazy(() => import('../features/entreno/SessionScreen'));
const Progreso = lazy(() => import('../features/progreso/Progreso'));
const Guia = lazy(() => import('../features/guia/Guia'));
const Ajustes = lazy(() => import('../features/ajustes/Ajustes'));
const Revision = lazy(() => import('../features/revision/Revision'));
const Checkin = lazy(() => import('../features/registro/CheckinPage'));
const Fotos = lazy(() => import('../features/fotos/Fotos'));
const Reloj = lazy(() => import('../features/reloj/Reloj'));
const Analisis = lazy(() => import('../features/analisis/Analisis'));

export function App() {
  return (
    <HashRouter>
      <ProgramProvider>
        <Shell />
      </ProgramProvider>
    </HashRouter>
  );
}

function Shell() {
  const settings = useSettings();
  const program = useProgram();
  const loc = useLocation();
  const [quick, setQuick] = useState<{ open: boolean; kind?: QuickKind; ml?: number; typing?: boolean }>({
    open: false,
  });

  useEffect(() => {
    applyTheme(settings?.theme);
  }, [settings?.theme]);
  // Cada pantalla nueva empieza arriba (como en iOS), no donde quedó la anterior.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname, settings?.onboarded]);
  useEffect(() => {
    if (settings?.onboarded) void ensureMealTemplates(program);
  }, [settings?.onboarded, program]);

  if (!settings || !settings.onboarded)
    return (
      <>
        <TopChrome>
          <InstallGuide />
        </TopChrome>
        <Onboarding />
      </>
    );

  const inSession = /^\/entreno\/\d+/.test(loc.pathname);
  return (
    <>
      <TopChrome>
        <UpdatePrompt />
        {!inSession && <ResumeSessionBanner />}
        <InstallGuide />
      </TopChrome>
      <ErrorBoundary resetKey={loc.pathname}>
        <Suspense
          fallback={
            <div className="pt-chrome-4 px-6 text-muted" role="status">
              Cargando…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Hoy onQuick={(kind) => setQuick({ open: true, kind })} />} />
            <Route path="/plan/*" element={<Plan />} />
            <Route path="/entreno/hoy" element={<StartTodaySession />} />
            <Route path="/entreno/hacer/:week/:day" element={<StartChosenSession />} />
            <Route path="/entreno/sin-equipo/:day" element={<StartSinEquipoSession />} />
            <Route path="/entreno/:id" element={<SessionScreen />} />
            <Route path="/progreso/*" element={<Progreso />} />
            <Route path="/guia/*" element={<Guia />} />
            <Route path="/ajustes" element={<Ajustes />} />
            <Route path="/revision" element={<Revision />} />
            <Route path="/checkin" element={<Checkin />} />
            <Route path="/fotos" element={<Fotos />} />
            <Route path="/reloj" element={<Reloj />} />
            <Route path="/analisis" element={<Analisis />} />
            <Route
              path="/registro/:tipo"
              element={<RegistroRoute onOpen={(kind, ml) => setQuick({ open: true, kind, ml })} />}
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <QuickSheet
        open={quick.open}
        initial={quick.kind}
        ml={quick.ml}
        typing={quick.typing}
        onClose={() => setQuick({ open: false })}
      />
      {!inSession && <BottomBar onOpen={(typing) => setQuick({ open: true, typing })} />}
      <Toaster />
    </>
  );
}

/** Enlaces directos: #/registro/agua?ml=500, #/registro/peso … */
function RegistroRoute({ onOpen }: { onOpen: (k: QuickKind, ml?: number) => void }) {
  const { tipo } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  useEffect(() => {
    const map: Record<string, QuickKind> = {
      agua: 'agua',
      peso: 'peso',
      comida: 'comida',
      sueno: 'sueño',
      sueño: 'sueño',
      grasa: 'grasa',
      cintura: 'cintura',
      brazo: 'brazo',
      creatina: 'creatina',
      kickboxing: 'kickboxing',
    };
    const k = map[tipo ?? ''];
    const ml = Number(sp.get('ml'));
    nav('/', { replace: true });
    if (k) onOpen(k, ml > 0 ? ml : undefined);
  }, [tipo, sp, nav, onOpen]);
  return null;
}

/** Abajo: un campo para registrar o buscar y tres pestañas de texto. */
function BottomBar({ onOpen }: { onOpen: (typing: boolean) => void }) {
  const tab = (to: string, label: string) => (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-[48px] flex-1 items-center justify-center text-[17px] transition ${
          isActive ? 'font-semibold text-fg' : 'text-muted'
        }`
      }
    >
      {label}
    </NavLink>
  );
  return (
    <div className="pb-float fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink">
      <div className="mx-auto max-w-xl px-4 pt-3">
        <div className="flex items-center rounded-full border border-[var(--outline)]">
          <button
            className="min-h-[50px] flex-1 truncate pl-5 text-left text-[17px] text-muted"
            onClick={() => onOpen(true)}
          >
            Registra o busca algo
          </button>
          <button
            aria-label="Registro rápido"
            onClick={() => onOpen(false)}
            className="flex h-[50px] w-[54px] items-center justify-center rounded-full"
          >
            <Icon name="plus" size={22} />
          </button>
        </div>
        <nav aria-label="Navegación principal" className="mt-1 flex">
          {tab('/', 'Hoy')}
          {tab('/plan', 'Plan')}
          {tab('/progreso', 'Progreso')}
        </nav>
      </div>
    </div>
  );
}
