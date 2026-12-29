import { leads } from '../../builder/routine';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Ciclo1Ajustes, Pantalla } from './Extras';
import { ComidaAjustes, TusDeportes, TuSemana } from './Semana';
import { TuMotivo, TusMaquinas } from './Personal';
import { Comentarios, TuPrograma } from './Programa';
import { useLiveQuery } from 'dexie-react-hooks';
import { plateSetupOf, sportOf, useCalendar, useProgram, useSettings, useToday } from '../../app/context';
import { db, type Settings } from '../../data/db';
import { activeSession, patchSettings } from '../../data/repo';
import { copiesDb } from '../../data/safety';
import { Copias } from './Copias';
import { nOf, tallyLines } from './tableNames';
import { encryptText } from '../../data/crypto';
import { backupToGitHub, decryptExport, fetchBackup, importAll, repoFrom } from '../../data/backup';
import { checkRepo, listBackups, type RemoteBackup } from '../../data/github';
import {
  counts,
  CSV_TABLES,
  csvFor,
  exportAll,
  previewMerge,
  saveExportFile,
  shareOrDownload,
  stamp,
  type CsvTable,
  type ExportFile,
} from '../../data/dataio';
import { clearDemo, hasRealData, loadDemo } from '../../data/demo';
import { buildIcs, type IcsEvent } from '../../domain/ics';
import { gymSessions, planFor, buildTimeline, weekOf } from '../../domain/calendar';
import { addDays, isoWeekday, mondayOf, parseNum, validStart } from '../../domain/dates';
import { sameSport, sportBy, sportsOf, sportsText } from '../../domain/sports';
import { effectiveRows, setsRepsText } from '../../domain/program';
import { ALL_PLATES_LB } from '../../domain/strength';
import { validEmail } from '../../domain/email';
import { Compartir } from './Compartir';
import { attempt, Icon, NumberInput, Page, Section, Sheet, toast } from '../../ui/ui';
import { dayTemplateOf } from '../../data/programSchema';
import { LanguagePicker } from '../../ui/Language';

const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5];

/** Las secciones de Ajustes: cada una en su pantalla, para no buscar en una lista de ocho pantallas. */
const GROUPS = [
  { id: 'perfil', icon: 'user', title: 'Perfil', note: 'Nombre, estatura, tus deportes y tu motivo' },
  { id: 'programa', icon: 'plan', title: 'Tu programa', note: 'Rutina, días de la semana y calendario' },
  { id: 'gimnasio', icon: 'weights', title: 'Gimnasio', note: 'Discos, barra, horas y tus máquinas' },
  { id: 'comida', icon: 'food', title: 'Comida', note: 'Qué se anota y qué se muestra' },
  { id: 'apariencia', icon: 'gear', title: 'Apariencia y sonido', note: 'Idioma, tema, sonido y pantalla' },
  { id: 'datos', icon: 'lock', title: 'Datos y copias', note: 'Respaldar, importar y borrar' },
  { id: 'compartir', icon: 'share', title: 'Compartir Loop', note: 'Enlace, código QR y cómo se instala' },
] as const;

export default function Ajustes() {
  const s = useSettings();
  const nav = useNavigate();
  const { hash } = useLocation();
  const { '*': id } = useParams();
  const group = GROUPS.find((g) => g.id === id);
  // Enlaces de antes: `/ajustes#exportar`.
  if (hash === '#exportar') return <Navigate to="/ajustes/datos" replace />;
  if (id && !group) return <Navigate to="/ajustes" replace />;
  if (!s) return <Page title={group?.title ?? 'Ajustes'}>Cargando…</Page>;
  // Abierta desde un enlace directo no hay a dónde volver: atrás lleva a la lista.
  const back = () => ((window.history.state as { idx?: number } | null)?.idx ? nav(-1) : nav('/ajustes'));
  if (group)
    return (
      <Page title={group.title} back={back}>
        <div className="space-y-8">
          {group.id === 'perfil' && (
            <>
              <Perfil s={s} />
              <TusDeportes s={s} />
              <TuMotivo s={s} />
            </>
          )}
          {group.id === 'programa' && (
            <>
              <TuPrograma />
              <TuSemana s={s} />
              <CalendarioIcs s={s} />
              <Ciclo1Ajustes />
            </>
          )}
          {group.id === 'gimnasio' && (
            <>
              <Gimnasio s={s} />
              <TusMaquinas s={s} />
            </>
          )}
          {group.id === 'comida' && <ComidaAjustes s={s} />}
          {group.id === 'apariencia' && (
            <>
              <Idioma />
              <Apariencia s={s} />
              <Pantalla />
            </>
          )}
          {group.id === 'compartir' && <Compartir />}
          {group.id === 'datos' && (
            <>
              <ExportImport s={s} />
              <Copias />
              <Respaldo s={s} />
              <Almacenamiento />
              <Demo s={s} />
              <Borrar />
            </>
          )}
        </div>
      </Page>
    );
  return (
    <Page title="Ajustes" back={() => nav(-1)}>
      <div className="space-y-8">
        <ul className="group-list">
          {GROUPS.map((g) => (
            <li key={g.id}>
              <Link to={`/ajustes/${g.id}`} className="flex min-h-[68px] items-center gap-3 px-4 py-2">
                <Icon name={g.icon} size={20} className="shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] leading-snug">{g.title}</span>{' '}
                  <span className="block text-sm text-muted">{g.note}</span>
                </span>
                <Icon name="next" size={18} className="shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
        <Comentarios />
        <p className="text-center text-xs text-muted">
          Loop v{__APP_VERSION__} · Sin servidor, sin analítica.{' '}
          <Link to="/guia/respaldo" className="underline">
            Cómo respaldar
          </Link>
        </p>
      </div>
    </Page>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: ReactNode;
}) {
  return (
    <label className="flex min-h-[48px] items-center justify-between gap-3">
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        className="h-6 w-6 accent-[rgb(var(--c-accent))]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function Perfil({ s }: { s: Settings }) {
  const [name, setName] = useState(s.name ?? '');
  const [email, setEmail] = useState(s.email ?? '');
  const [start, setStart] = useState(s.startDate);
  const [height, setHeight] = useState(String(s.heightCm));
  const [sport, setSport] = useState(s.sportName ?? 'Kickboxing');
  const [target, setTarget] = useState(String(s.targetWeightKg));
  // Una rutina hecha en Loop no tiene meta de peso.
  const built = !!useProgram().builder;
  const save = async () => {
    if (!validStart(start)) return toast('La fecha de inicio no es válida. Revisa el año.');
    if (!validEmail(email)) return toast('Revisa el correo.');
    const h = parseNum(height);
    const t = parseNum(target);
    if (!(h > 120 && h < 230) || !(t > 40 && t < 200)) return toast('Revisa estatura y meta.');
    if ((s.moreSports ?? []).some((x) => sameSport(x, sport)))
      return toast(`${sport.trim()} ya está en tus deportes`);
    const startDate = isoWeekday(start) === 1 ? start : mondayOf(start);
    await patchSettings({
      name: name.trim() || undefined,
      email: email.trim() || undefined,
      startDate,
      heightCm: h,
      targetWeightKg: t,
      sportName: sport.trim(),
    });
    setStart(startDate);
    toast('Perfil guardado.');
  };
  return (
    <Section title="Perfil">
      <div>
        <label htmlFor="aj-name" className="label">
          Nombre
        </label>
        <input id="aj-name" className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor="aj-email" className="label">
          Correo (opcional)
        </label>
        <input
          id="aj-email"
          type="email"
          className="field"
          autoComplete="email"
          maxLength={120}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="mt-1 text-sm text-muted">Se queda en este teléfono. Loop no lo envía a nadie.</p>
      </div>
      <div>
        <label htmlFor="aj-start" className="label">
          {built ? 'Fecha de inicio de tu rutina (lunes)' : 'Fecha de inicio del ciclo (lunes)'}
        </label>
        <input
          id="aj-start"
          type="date"
          className="field"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        {start !== s.startDate && (
          <p className="mt-1 text-sm text-warn">
            Cambiar la fecha mueve todo el calendario. Tus registros no se borran.
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumberInput label="Estatura" suffix="cm" value={height} onChange={setHeight} />
        {!built && <NumberInput label="Peso meta" suffix="kg" value={target} onChange={setTarget} />}
      </div>
      <div>
        <label htmlFor="aj-sport" className="label">
          Deporte principal, además de las pesas
        </label>
        <input
          id="aj-sport"
          className="field"
          value={sport}
          placeholder="Vacío = solo fuerza"
          onChange={(e) => setSport(e.target.value)}
        />
      </div>
      <button className="btn-ghost w-full" onClick={save}>
        Guardar perfil
      </button>
    </Section>
  );
}

function Gimnasio({ s }: { s: Settings }) {
  const ps = plateSetupOf(s);
  const lb = ps.unit === 'lb';
  const [bar, setBar] = useState(String(ps.bar));
  const all = lb ? ALL_PLATES_LB : ALL_PLATES;
  return (
    <Section title="Gimnasio y horarios">
      <div role="radiogroup" aria-label="Discos del gimnasio" className="segmented">
        {(
          [
            ['lb', 'Libras (lb)'],
            ['kg', 'Kilos (kg)'],
          ] as const
        ).map(([u, t]) => (
          <button
            key={u}
            role="radio"
            aria-checked={ps.unit === u}
            onClick={() => {
              void patchSettings({ plateUnit: u });
              setBar(String(plateSetupOf(s, u).bar));
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Para la calculadora de discos y las series de aproximación. Las cargas del plan y tu historial siguen
        en kg.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <NumberInput
          label="Barra"
          suffix={ps.unit}
          value={bar}
          onChange={(v) => {
            setBar(v);
            const n = parseNum(v);
            if (lb ? n > 0 && n < 90 : n > 0 && n < 40) void patchSettings(lb ? { barLb: n } : { barKg: n });
          }}
        />
        <div />
        <div>
          <label htmlFor="aj-gym" className="label">
            Hora del gimnasio
          </label>
          <input
            id="aj-gym"
            type="time"
            className="field"
            value={s.gymTime}
            onChange={(e) => e.target.value && patchSettings({ gymTime: e.target.value })}
          />
        </div>
        <div hidden={!sportOf(s).on}>
          <label htmlFor="aj-kb" className="label">
            Hora de {sportsText(sportsOf(s)).toLowerCase() || 'tu otro deporte'}
          </label>
          <input
            id="aj-kb"
            type="time"
            className="field"
            value={s.kickboxingTime}
            onChange={(e) => e.target.value && patchSettings({ kickboxingTime: e.target.value })}
          />
        </div>
      </div>
      <fieldset>
        <legend className="label">Discos disponibles (por lado)</legend>
        <div className="flex flex-wrap gap-2">
          {all.map((p) => {
            const on = ps.plates.includes(p);
            const next = (on ? ps.plates.filter((x) => x !== p) : [...ps.plates, p]).sort((a, b) => b - a);
            return (
              <button
                key={p}
                className="chip"
                aria-pressed={on}
                disabled={on && ps.plates.length === 1}
                onClick={() => patchSettings(lb ? { platesLb: next } : { plates: next })}
              >
                {String(p).replace('.', ',')} {ps.unit}
              </button>
            );
          })}
        </div>
      </fieldset>
    </Section>
  );
}

function Idioma() {
  // Cambiarlo vuelve a abrir la app: con un entreno abierto, espera.
  const open = useLiveQuery(() => db.sessions.where('status').equals('active').count(), []);
  return (
    <Section title="Idioma">
      <LanguagePicker disabled={open === undefined || open > 0} />
      <p className="text-sm text-muted">
        {open
          ? 'Termina el entreno que tienes abierto para cambiarlo.'
          : 'La app se vuelve a abrir. Tus datos no cambian; lo que escribiste tú queda como lo escribiste.'}
      </p>
    </Section>
  );
}

function Apariencia({ s }: { s: Settings }) {
  const opts: [Settings['theme'], string][] = [
    ['dark', 'Oscuro'],
    ['light', 'Claro'],
    ['system', 'Sistema'],
  ];
  return (
    <Section title="Apariencia y sonido">
      <div className="flex gap-2" role="radiogroup" aria-label="Tema">
        {opts.map(([k, l]) => (
          <button
            key={k}
            role="radio"
            aria-checked={s.theme === k}
            className="chip flex-1"

            onClick={() => patchSettings({ theme: k })}
          >
            {l}
          </button>
        ))}
      </div>
      <Toggle
        label="Sonido al terminar el descanso"
        checked={s.sound}
        onChange={(v) => patchSettings({ sound: v })}
        hint="El iPhone en silencio no suena. Safari en iPhone no permite vibrar desde una web: la pantalla destella al terminar."
      />
    </Section>
  );
}

function CalendarioIcs({ s }: { s: Settings }) {
  const program = useProgram();
  const cal = useCalendar();
  const make = async () => {
    if (!cal) return;
    const events: IcsEvent[] = [];
    for (const g of gymSessions(cal.cfg)) {
      const t = dayTemplateOf(program, g.day);
      const mains = effectiveRows(program, g.week, g.day, [])
        .filter((r) => leads(program, r.exercise))
        .map((r) => `${r.exercise.name} ${setsRepsText(r)}`);
      events.push({
        uid: `loop-gym-${g.date}@loop`,
        date: g.date,
        start: s.gymTime,
        durationMin: 90,
        title: `Loop · Día ${g.day} – ${t.name} (S${g.week})`,
        description: `Calentamiento ${t.warmup}. ${mains.join(' · ')}`,
        alarmMin: 60,
      });
    }
    const tl = buildTimeline(cal.cfg);
    if (tl.length) {
      const end = addDays(tl[tl.length - 1].monday, 6);
      for (let d = tl[0].monday; d <= end; d = addDays(d, 1)) {
        const p = planFor(d, cal.cfg, tl);
        if (p.kind === 'kickboxing' && !p.holiday)
          events.push({
            uid: `loop-kb-${d}@loop`,
            date: d,
            start: s.kickboxingTime,
            durationMin: 90,
            title: sportBy(sportsOf(s), p.sport).name,
            description: 'Regístralo en Loop: duración y RPE.',
            alarmMin: 60,
          });
      }
    }
    await shareOrDownload(`loop-calendario-${s.startDate}.ics`, buildIcs(events), 'text/calendar');
  };
  return (
    <Section title="Calendario del iPhone">
      <p className="text-sm text-muted">
        Archivo .ics con las sesiones de gimnasio a las {s.gymTime}
        {sportOf(s).on && ` y ${sportsText(sportsOf(s)).toLowerCase()} a las ${s.kickboxingTime}`}, con alarma
        60 minutos antes. Si cambias el calendario, descárgalo de nuevo (los eventos se actualizan, no se
        duplican).
      </p>
      <button className="btn-ghost w-full" onClick={make}>
        Descargar calendario (.ics)
      </button>
    </Section>
  );
}

function PassSheet({
  open,
  title,
  confirm,
  onClose,
  onOk,
  children,
}: {
  open: boolean;
  title: string;
  confirm: string;
  onClose: () => void;
  onOk: (p: string) => Promise<void>;
  children?: ReactNode;
}) {
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (open) {
      setP('');
      setErr('');
    }
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!p) return setErr('Escribe la frase.');
          setBusy(true);
          setErr('');
          try {
            await onOk(p);
            onClose();
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
        <label htmlFor="pass" className="label">
          Frase de cifrado
        </label>
        <input
          id="pass"
          type="password"
          className="field"
          value={p}
          onChange={(e) => setP(e.target.value)}
          autoComplete="current-password"
          autoFocus
        />
        {err && (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Trabajando…' : confirm}
        </button>
      </form>
    </Sheet>
  );
}

function Respaldo({ s }: { s: Settings }) {
  const [owner, setOwner] = useState(s.backup.owner ?? '');
  const [repo, setRepo] = useState(s.backup.repo || 'loop-data');
  const [token, setToken] = useState('');
  const [protect, setProtect] = useState(!!s.backup.tokenEnc);
  const [sheet, setSheet] = useState<null | 'backup' | 'saveToken' | 'list' | 'restore'>(null);
  const [remote, setRemote] = useState<RemoteBackup[] | null>(null);
  const [chosen, setChosen] = useState<RemoteBackup | null>(null);
  const [pending, setPending] = useState<ExportFile | null>(null);
  const [photoBytes, setPhotoBytes] = useState<number | null>(null);
  const logs = useLiveQuery(() => db.backups.orderBy('ts').reverse().limit(5).toArray(), []) ?? [];
  const hasToken = !!(s.backup.tokenPlain || s.backup.tokenEnc);

  useEffect(() => {
    if (!s.backup.includePhotos) return setPhotoBytes(null);
    void db.photos.toArray().then((ps) => setPhotoBytes(ps.reduce((a, p) => a + p.blob.size, 0)));
  }, [s.backup.includePhotos]);

  const saveConn = async (tokenPass?: string) => {
    const backup = { ...s.backup, owner: owner.trim(), repo: repo.trim() || 'loop-data' };
    if (token.trim()) {
      if (protect) {
        if (!tokenPass) return setSheet('saveToken');
        backup.tokenEnc = JSON.stringify(await encryptText(token.trim(), tokenPass));
        delete backup.tokenPlain;
      } else {
        backup.tokenPlain = token.trim();
        delete backup.tokenEnc;
      }
    }
    await patchSettings({ backup });
    setToken('');
    toast('Conexión guardada en este dispositivo.');
  };

  const test = async () => {
    try {
      if (s.backup.tokenEnc && !s.backup.tokenPlain)
        return toast('El token está protegido: usa "Respaldar ahora" para probarlo con tu frase.');
      const r = await repoFrom(s);
      const info = await checkRepo(r);
      toast(
        info.private
          ? 'Conexión correcta. El repositorio es privado.'
          : 'Conexión correcta, pero el repositorio es PÚBLICO. Hazlo privado.',
      );
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const openList = async (pass?: string) => {
    const r = await repoFrom(s, pass);
    setRemote(await listBackups(r));
    setSheet('list');
  };

  return (
    <Section title="Respaldo cifrado en GitHub">
      <p className="text-sm text-muted">
        Opcional. Se cifra en el iPhone antes de subirlo; GitHub solo ve texto ilegible.{' '}
        <Link to="/guia/respaldo" className="text-accent-text underline">
          Cómo crear el repositorio y el token
        </Link>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="gh-owner" className="label">
            Usuario de GitHub
          </label>
          <input
            id="gh-owner"
            className="field"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <div>
          <label htmlFor="gh-repo" className="label">
            Repositorio privado
          </label>
          <input
            id="gh-repo"
            className="field"
            value={repo}
            onChange={(e) => setRepo(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
      </div>
      <div>
        <label htmlFor="gh-token" className="label">
          Token{' '}
          {hasToken && (
            <span className="text-ok">(guardado{s.backup.tokenEnc ? ', protegido con frase' : ''})</span>
          )}
        </label>
        <input
          id="gh-token"
          type="password"
          className="field"
          value={token}
          placeholder={hasToken ? 'Pega uno nuevo para reemplazarlo' : 'github_pat_…'}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      </div>
      <Toggle
        label="Proteger el token con mi frase de cifrado"
        checked={protect}
        onChange={setProtect}
        hint="Así no queda en texto plano en el dispositivo. Usa la misma frase del respaldo."
      />
      <Toggle
        label="Incluir fotos"
        checked={s.backup.includePhotos}
        onChange={(v) => patchSettings({ backup: { ...s.backup, includePhotos: v } })}
        hint={
          photoBytes !== null
            ? `Tus fotos ocupan ${(photoBytes / 1024 / 1024).toFixed(1)} MB (el respaldo crece ~33 % más).`
            : 'Por defecto las fotos no salen del dispositivo.'
        }
      />
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost" onClick={() => saveConn()}>
          Guardar conexión
        </button>
        <button className="btn-ghost" onClick={test} disabled={!hasToken}>
          Probar conexión
        </button>
        <button
          className="btn-primary"
          onClick={() => setSheet('backup')}
          disabled={!hasToken || !s.backup.owner}
        >
          Respaldar ahora
        </button>
        <button
          className="btn-ghost"
          onClick={() =>
            s.backup.tokenEnc && !s.backup.tokenPlain
              ? setSheet('restore')
              : openList().catch((e) => toast((e as Error).message))
          }
          disabled={!hasToken || !s.backup.owner}
        >
          Restaurar…
        </button>
      </div>
      <p className="text-sm text-muted">
        Último respaldo: {s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleString('es-CO') : 'nunca'}
      </p>
      {logs.length > 0 && (
        <ul className="space-y-1 text-xs">
          {logs.map((l) => (
            <li key={l.id} className={l.result === 'ok' ? 'text-muted' : 'text-bad'}>
              {new Date(l.ts).toLocaleString('es-CO')} · {l.target} ·{' '}
              {l.result === 'ok' ? `${(l.bytes / 1024).toFixed(0)} KB` : l.message}
            </li>
          ))}
        </ul>
      )}

      <PassSheet
        open={sheet === 'saveToken'}
        title="Proteger el token"
        confirm="Guardar"
        onClose={() => setSheet(null)}
        onOk={(p) => saveConn(p)}
      />
      <PassSheet
        open={sheet === 'backup'}
        title="Respaldar en GitHub"
        confirm="Cifrar y subir"
        onClose={() => setSheet(null)}
        onOk={async (p) => {
          const r = await backupToGitHub(s, p, p);
          toast(`Respaldo subido (${(r.bytes / 1024).toFixed(0)} KB).`);
        }}
      >
        <p className="text-sm text-muted">
          Usa siempre la misma frase y guárdala en tu gestor de contraseñas: sin ella no se puede restaurar.
        </p>
      </PassSheet>
      <PassSheet
        open={sheet === 'restore' && !chosen}
        title="Desbloquear el token"
        confirm="Ver respaldos"
        onClose={() => setSheet(null)}
        onOk={(p) => openList(p)}
      />
      <Sheet open={sheet === 'list'} onClose={() => setSheet(null)} title="Respaldos en GitHub">
        {remote && remote.length === 0 && <p className="text-muted">No hay respaldos todavía.</p>}
        <ul className="space-y-2">
          {remote?.map((b) => (
            <li key={b.path}>
              <button
                className="btn-ghost w-full justify-between"
                onClick={() => {
                  setChosen(b);
                  setSheet(null);
                  setTimeout(() => setSheet('restore'), 0);
                }}
              >
                <span>
                  {b.name === 'latest.json.enc'
                    ? 'Último respaldo'
                    : b.name.replace('.json.enc', '').replace('_', ' ')}
                </span>
                <span className="text-xs text-muted">{(b.size / 1024).toFixed(0)} KB</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      <PassSheet
        open={sheet === 'restore' && !!chosen}
        title="Descifrar respaldo"
        confirm="Descifrar"
        onClose={() => {
          setSheet(null);
          setChosen(null);
        }}
        onOk={async (p) => {
          if (!chosen) return;
          setPending(await fetchBackup(s, chosen.path, p, p));
          setChosen(null);
        }}
      />
      <ImportConfirm file={pending} onClose={() => setPending(null)} />
    </Section>
  );
}

function ImportConfirm({ file, onClose }: { file: ExportFile | null; onClose: () => void }) {
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<[string, string][] | null>(null);
  useEffect(() => {
    setPlan(null);
    if (!file) return;
    let live = true;
    void attempt(async () => {
      const lines = tallyLines(await previewMerge(file));
      if (live) setPlan(lines);
    });
    return () => {
      live = false;
    };
  }, [file]);
  if (!file) return null;
  return (
    <Sheet open={!!file} onClose={onClose} title="Importar datos">
      <p className="mb-2 text-sm">
        Archivo de Loop v{file.app}, exportado el {file.exportedAt.slice(0, 24)}.
      </p>
      <ul className="mb-4 grid grid-cols-2 gap-1 text-sm">
        {counts(file).map(([t, n]) => (
          <li key={t} className="rounded bg-surface px-2 py-1">
            {nOf(t, n)}
          </li>
        ))}
      </ul>
      <div className="mb-3 flex gap-2" role="radiogroup" aria-label="Modo">
        <button
          role="radio"
          aria-checked={mode === 'merge'}
          className="chip flex-1"
          onClick={() => setMode('merge')}
        >
          Fusionar
        </button>
        <button
          role="radio"
          aria-checked={mode === 'replace'}
          className="chip flex-1"
          onClick={() => setMode('replace')}
        >
          Reemplazar
        </button>
      </div>
      {mode === 'merge' ? (
        <div className="mb-4 space-y-2 text-sm">
          <p className="text-muted">
            Agrega lo que falta, sin borrar ni repetir. Si algo cambió en los dos lados, queda la edición más
            reciente y, si no se sabe cuál es, la de aquí. Lo que borraste aquí y sigue en el archivo vuelve.
          </p>
          {plan ? (
            <ul aria-label="Qué va a pasar" className="space-y-1">
              {plan.map(([label, text]) => (
                <li key={label}>
                  <b>{label}:</b> {text}.
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="text-muted">
              Comparando con lo que tienes…
            </p>
          )}
        </div>
      ) : (
        <p className="mb-4 text-sm text-muted">
          Deja en este dispositivo solo lo del archivo. Se conservan la conexión con GitHub
          {file.includesPhotos ? '' : ' y tus fotos, porque el archivo no las trae'}. Lo que tienes ahora
          queda en Copias de seguridad.
        </p>
      )}
      <button
        className={mode === 'replace' ? 'btn w-full bg-bad text-white' : 'btn-primary w-full'}
        disabled={busy || (mode === 'merge' && !plan)}
        onClick={async () => {
          if (mode === 'replace' && (await activeSession()))
            return toast('Termina el entreno en curso antes de reemplazar tus datos.');
          setBusy(true);
          try {
            await importAll(file, mode);
            toast('Datos importados.');
            onClose();
          } catch (e) {
            toast(`No se pudo importar: ${(e as Error).message}`);
          } finally {
            setBusy(false);
          }
        }}
      >
        {mode === 'replace' ? 'Reemplazar mis datos' : 'Fusionar'}
      </button>
    </Sheet>
  );
}

/** Saves everything to a file and notes when. If the person closes the share sheet, it does not count. */
async function saveBackupFile(photos: boolean) {
  const f = await exportAll({ includePhotos: photos });
  if (!(await saveExportFile(f))) return false;
  await patchSettings({ lastExportAt: Date.now() });
  await db.backups.add({
    ts: Date.now(),
    target: 'archivo',
    bytes: JSON.stringify(f).length,
    result: 'ok',
  });
  return true;
}

function ExportImport({ s }: { s: Settings }) {
  const [photos, setPhotos] = useState(false);
  const [raw, setRaw] = useState<string | null>(null);
  const [pending, setPending] = useState<ExportFile | null>(null);
  const exportJson = () => attempt(() => saveBackupFile(photos));
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    try {
      const parsed = JSON.parse(text) as { ciphertext?: string };
      if (parsed.ciphertext) return setRaw(text);
      setPending(await decryptExport(text, ''));
    } catch (e) {
      toast((e as Error).message);
    }
  };
  return (
    <Section title="Exportar e importar">
      <Toggle label="Incluir fotos en la exportación" checked={photos} onChange={setPhotos} />
      <button className="btn-ghost w-full" onClick={exportJson}>
        Guardar respaldo en Archivos (JSON)
      </button>
      <p className="text-xs text-muted">
        Se abre el menú de compartir: elige Guardar en Archivos y una carpeta de iCloud Drive. Incluye tu
        programa, tus entrenos, tus registros y tu perfil; no va cifrado.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {(Object.keys(CSV_TABLES) as CsvTable[]).map((t) => (
          <button
            key={t}
            className="btn-ghost btn-sm"
            onClick={async () => shareOrDownload(`loop-${t}-${stamp()}.csv`, await csvFor(t), 'text/csv')}
          >
            CSV {CSV_TABLES[t].label.toLowerCase()}
          </button>
        ))}
      </div>
      <label className="btn-ghost w-full cursor-pointer">
        Importar archivo (JSON o respaldo .enc)
        <input
          type="file"
          accept=".json,.enc,application/json"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0]).finally(() => (e.target.value = ''))}
        />
      </label>
      <p className="text-xs text-muted">
        La exportación no incluye tu token de GitHub. Último export:{' '}
        {s.lastExportAt ? new Date(s.lastExportAt).toLocaleString('es-CO') : 'nunca'}.
      </p>
      <PassSheet
        open={!!raw}
        title="Respaldo cifrado"
        confirm="Descifrar"
        onClose={() => setRaw(null)}
        onOk={async (p) => setPending(await decryptExport(raw!, p))}
      />
      <ImportConfirm file={pending} onClose={() => setPending(null)} />
    </Section>
  );
}

function Almacenamiento() {
  const [info, setInfo] = useState<{ usage?: number; quota?: number; persisted?: boolean }>({});
  const refresh = async () => {
    const est = await navigator.storage?.estimate?.().catch(() => undefined);
    const persisted = await navigator.storage?.persisted?.().catch(() => undefined);
    setInfo({ usage: est?.usage, quota: est?.quota, persisted });
  };
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <Section title="Almacenamiento">
      <p className="text-sm">
        Uso: {info.usage !== undefined ? `${(info.usage / 1024 / 1024).toFixed(1)} MB` : 'desconocido'}
        {info.quota ? ` de ${(info.quota / 1024 / 1024 / 1024).toFixed(1)} GB disponibles` : ''}.
      </p>
      <p className={`text-sm ${info.persisted ? 'text-ok' : 'text-warn'}`}>
        {info.persisted
          ? 'Almacenamiento persistente activo: el sistema no debería borrar tus datos.'
          : 'Almacenamiento no persistente: el sistema podría borrar datos si falta espacio. Respalda con frecuencia.'}
      </p>
      {!info.persisted && (
        <button
          className="btn-ghost w-full"
          onClick={async () => {
            const ok = await navigator.storage?.persist?.().catch(() => false);
            toast(
              ok
                ? 'Listo: almacenamiento persistente.'
                : 'El navegador no lo concedió. En iPhone suele concederse al instalar la app en la pantalla de inicio.',
            );
            void refresh();
          }}
        >
          Pedir almacenamiento persistente
        </button>
      )}
    </Section>
  );
}

function Demo({ s }: { s: Settings }) {
  const program = useProgram();
  const cal = useCalendar();
  const today = useToday();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setBusy(true);
    await attempt(async () => {
      const ws = cal && weekOf(today, cal.cfg, cal.timeline);
      await loadDemo(program, today, ws?.status === 'active' ? ws.week : undefined);
      toast('Datos de demostración cargados.');
    });
    setBusy(false);
    setAsk(false);
  };
  return (
    <Section title="Datos de demostración">
      <p className="text-sm text-muted">
        6 semanas ficticias para ver todas las gráficas e insights. Quedan marcadas y se borran con un toque,
        sin tocar tus datos reales.
      </p>
      {s.demoLoaded ? (
        <button
          className="btn-ghost w-full"
          onClick={() =>
            attempt(async () => {
              await clearDemo();
              toast('Datos de demostración borrados.');
            })
          }
        >
          Borrar datos de demostración
        </button>
      ) : (
        <button
          className="btn-ghost w-full"
          disabled={busy}
          onClick={async () => ((await hasRealData()) ? setAsk(true) : load())}
        >
          Cargar datos de demostración
        </button>
      )}
      <Sheet open={ask} onClose={() => setAsk(false)} title="Ya tienes datos reales">
        <p className="mb-4">
          La demo se mezclará en las gráficas con tus registros reales hasta que la borres. Los días que ya
          tienen registro no se tocan.
        </p>
        <button className="btn-primary w-full" onClick={load} disabled={busy}>
          Cargar de todas formas
        </button>
      </Sheet>
    </Section>
  );
}

function Borrar() {
  const [step, setStep] = useState(0);
  const [text, setText] = useState('');
  return (
    <Section title="Zona de peligro">
      <button className="btn w-full border border-bad text-bad" onClick={() => setStep(1)}>
        Borrar todos mis datos
      </button>
      <Sheet open={step > 0} onClose={() => setStep(0)} title="Borrar todos mis datos">
        {step === 1 ? (
          <>
            <p className="mb-4">
              Se borrarán sesiones, series, registros, comidas, fotos, ajustes, las copias de seguridad y la
              conexión con GitHub de este dispositivo. Tus respaldos en GitHub y en Archivos no se tocan. No
              se puede deshacer.
            </p>
            <button
              className="btn-ghost mb-2 w-full"
              onClick={() =>
                attempt(async () => {
                  if (await saveBackupFile(true)) toast('Respaldo guardado.');
                })
              }
            >
              Guardar un respaldo primero
            </button>
            <button className="btn w-full bg-bad text-white" onClick={() => setStep(2)}>
              Entiendo, continuar
            </button>
          </>
        ) : (
          <>
            <label htmlFor="del" className="label">
              Escribe BORRAR para confirmar
            </label>
            <input
              id="del"
              className="field mb-4"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoCapitalize="characters"
            />
            <button
              className="btn w-full bg-bad text-white"
              disabled={text.trim().toUpperCase() !== 'BORRAR'}
              onClick={async () => {
                await db.delete();
                await copiesDb.delete();
                Object.keys(localStorage)
                  .filter((k) => k.startsWith('loop'))
                  .forEach((k) => localStorage.removeItem(k));
                location.replace(`${import.meta.env.BASE_URL}#/`);
                location.reload();
              }}
            >
              Borrar definitivamente
            </button>
          </>
        )}
      </Sheet>
    </Section>
  );
}
