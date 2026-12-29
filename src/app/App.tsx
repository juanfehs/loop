import { lazy, Suspense, useEffect, useState } from 'react';
import {
  HashRouter,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { applyTheme, ProgramProvider, useProgram, useSettings } from './context';
import { slideThumbs } from '../ui/motion';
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
const Historia = lazy(() => import('../features/historia/Historia'));
const Reloj = lazy(() => import('../features/reloj/Reloj'));
const Analisis = lazy(() => import('../features/analisis/Analisis'));
const CrearPage = lazy(() => import('../features/crear/CrearPage'));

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
  const [quick, setQuick] = useState<{ open: boolean; kind?: QuickKind; ml?: number; sport?: string }>({
    open: false,
  });

  useEffect(() => {
    applyTheme(settings?.theme);
  }, [settings?.theme]);
  useEffect(() => slideThumbs(), []);
  // Ir atrás con una hoja abierta la dejaba encima de la otra pantalla. Los enlaces `/registro/…` la abren.
  const navType = useNavigationType();
  useEffect(() => {
    if (navType === 'POP' && !loc.pathname.startsWith('/registro/'))
      setQuick((q) => (q.open ? { open: false } : q));
  }, [loc.key, loc.pathname, navType]);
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
  // El creador trae su propio Atrás; con la barra abajo, en un teléfono pequeño tapaba el botón.
  const inBuilder = loc.pathname === '/crear';
  return (
    <>
      <TopChrome>
        <UpdatePrompt />
        {!inSession && <ResumeSessionBanner />}
        <InstallGuide />
      </TopChrome>
      <ErrorBoundary resetKey={loc.pathname + loc.search}>
        <Suspense
          fallback={
            <div className="pt-chrome-4 px-6 text-muted" role="status">
              Cargando…
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={<Hoy onQuick={(kind, sport) => setQuick({ open: true, kind, sport })} />}
            />
            <Route path="/plan/*" element={<Plan />} />
            <Route path="/entreno/hoy" element={<StartTodaySession />} />
            <Route path="/entreno/hacer/:week/:day" element={<StartChosenSession />} />
            <Route path="/entreno/sin-equipo/:day" element={<StartSinEquipoSession />} />
            <Route path="/entreno/:id" element={<SessionScreen />} />
            <Route path="/progreso/*" element={<Progreso />} />
            <Route path="/guia/*" element={<Guia />} />
            <Route path="/ajustes/*" element={<Ajustes />} />
            <Route path="/revision" element={<Revision />} />
            <Route path="/checkin" element={<Checkin />} />
            <Route path="/fotos" element={<Fotos />} />
            <Route path="/historia/:id" element={<Historia />} />
            <Route path="/reloj" element={<Reloj />} />
            <Route path="/analisis" element={<Analisis />} />
            <Route path="/crear" element={<CrearPage />} />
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
        sport={quick.sport}
        ml={quick.ml}
        onClose={() => setQuick({ open: false })}
      />
      {!inSession && !inBuilder && <BottomBar onOpen={() => setQuick({ open: true })} />}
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
      deporte: 'deporte',
    };
    const k = map[tipo ?? ''];
    const ml = Number(sp.get('ml'));
    nav('/', { replace: true });
    if (k) onOpen(k, ml > 0 ? ml : undefined);
  }, [tipo, sp, nav, onOpen]);
  return null;
}

/** Abajo: las cuatro pantallas y, en el centro, registrar. El campo para escribir abre esa hoja. */
function BottomBar({ onOpen }: { onOpen: () => void }) {
  const tab = (to: string, icon: string, label: string) => (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs transition ${
          isActive ? 'font-semibold text-fg' : 'text-muted'
        }`
      }
    >
      <Icon name={icon} size={24} />
      {label}
    </NavLink>
  );
  return (
    <div className="pb-float fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink">
      <nav aria-label="Navegación principal" className="mx-auto flex max-w-xl items-center px-2 pt-1.5">
        {tab('/', 'home', 'Hoy')}
        {tab('/plan', 'plan', 'Plan')}
        <button
          aria-label="Registro rápido"
          onClick={onOpen}
          className="mx-2 flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-fg text-ink transition active:scale-95"
        >
          <Icon name="plus" size={26} />
        </button>
        {tab('/progreso', 'chart', 'Progreso')}
        {tab('/guia', 'book', 'Guía')}
      </nav>
    </div>
  );
}
