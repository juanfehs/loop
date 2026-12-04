import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Photo } from '../../data/db';
import { useToday } from '../../app/context';
import { useTrend } from '../../app/hooks';
import { formatDate, fmtKg } from '../../domain/dates';
import { Empty, Icon, Page, Section, toast } from '../../ui/ui';

type Pose = Photo['pose'];
const POSES: [Pose, string][] = [
  ['frente', 'Frente'],
  ['lado', 'Lado'],
  ['espalda', 'Espalda'],
];

function useObjectUrl(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
  return url;
}

async function toJpeg(source: CanvasImageSource, w: number, h: number, mirror: boolean): Promise<Blob> {
  const max = 1440;
  const scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext('2d')!;
  if (mirror) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('No se pudo guardar la foto.'))), 'image/jpeg', 0.85),
  );
}

export default function Fotos() {
  const nav = useNavigate();
  const today = useToday();
  const trend = useTrend(today);
  const [pose, setPose] = useState<Pose>('frente');
  const [camera, setCamera] = useState(false);
  const photos = useLiveQuery(() => db.photos.where('pose').equals(pose).sortBy('date'), [pose]) ?? [];
  const last = photos[photos.length - 1];

  const save = async (blob: Blob) => {
    await db.photos.add({
      date: today,
      pose,
      blob,
      weightKg: trend.hasData ? Math.round(trend.current * 10) / 10 : undefined,
    });
    toast('Foto guardada solo en este dispositivo.');
  };

  return (
    <Page title="Fotos de progreso" back={() => nav(-1)}>
      <div className="mb-4 flex gap-2" role="tablist" aria-label="Pose">
        {POSES.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={pose === k}
            className="chip flex-1"
            aria-pressed={pose === k}
            onClick={() => setPose(k)}
          >
            {l}
          </button>
        ))}
      </div>
      <p className="mb-4 text-sm text-muted">
        Una vez al mes, misma luz, misma hora y misma distancia. La foto anterior aparece en transparencia
        para repetir la pose. Las fotos no salen del iPhone salvo que actives "Incluir fotos" en el respaldo.
      </p>
      <div className="mb-6 grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={() => setCamera(true)}>
          <Icon name="camera" /> Tomar foto
        </button>
        <label className="btn-ghost cursor-pointer">
          <Icon name="photo" /> Desde galería
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const bmp = await createImageBitmap(f);
              await save(await toJpeg(bmp, bmp.width, bmp.height, false));
            }}
          />
        </label>
      </div>
      {camera && (
        <Camera
          ghost={last?.blob}
          onClose={() => setCamera(false)}
          onShot={async (b) => (await save(b), setCamera(false))}
        />
      )}
      {photos.length >= 2 ? (
        <Comparator photos={photos} />
      ) : photos.length === 1 ? (
        <Empty>Con la próxima foto podrás compararlas.</Empty>
      ) : (
        <Empty>Aún no hay fotos de {pose}.</Empty>
      )}
      {photos.length > 0 && (
        <Section title="Historial">
          <ul className="grid grid-cols-3 gap-2">
            {[...photos].reverse().map((p) => (
              <Thumb key={p.id} p={p} />
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}

function Thumb({ p }: { p: Photo }) {
  const url = useObjectUrl(p.blob);
  return (
    <li className="relative">
      <img
        src={url}
        alt={`Foto de ${p.pose} del ${formatDate(p.date)}`}
        className="aspect-[3/4] w-full rounded-lg object-cover"
      />
      <span className="num absolute bottom-1 left-1 rounded bg-black/60 px-1 text-xs text-white">
        {formatDate(p.date)}
      </span>
      <button
        className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white"
        aria-label={`Borrar foto del ${formatDate(p.date)}`}
        onClick={async () => {
          if (!confirm('¿Borrar esta foto? No se puede deshacer.')) return;
          await db.photos.delete(p.id!);
        }}
      >
        <Icon name="trash" size={18} />
      </button>
    </li>
  );
}

function Camera({
  ghost,
  onClose,
  onShot,
}: {
  ghost?: Blob;
  onClose: () => void;
  onShot: (b: Blob) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [err, setErr] = useState('');
  const [opacity, setOpacity] = useState(0.35);
  const ghostUrl = useObjectUrl(ghost);
  const [timer, setTimer] = useState(0);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error('Este navegador no permite usar la cámara aquí. Usa "Desde galería".');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (video.current) {
          video.current.srcObject = stream;
          await video.current.play();
        }
      } catch (e) {
        setErr(
          (e as Error).name === 'NotAllowedError'
            ? 'Sin permiso para la cámara. Actívalo en Ajustes del iPhone o usa "Desde galería".'
            : (e as Error).message,
        );
      }
    })();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [facing]);

  const shoot = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    onShot(await toJpeg(v, v.videoWidth, v.videoHeight, facing === 'user'));
  };

  // Cuenta regresiva con setTimeout encadenados (no setInterval).
  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      setCount(null);
      void shoot();
      return;
    }
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black"
      role="dialog"
      aria-modal="true"
      aria-label="Cámara"
    >
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={video}
          playsInline
          muted
          className={`h-full w-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`}
        />
        {ghostUrl && (
          <img
            src={ghostUrl}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
            style={{ opacity }}
          />
        )}
        {count !== null && (
          <div className="absolute inset-0 flex items-center justify-center text-8xl font-bold text-white drop-shadow">
            {count}
          </div>
        )}
        {err && (
          <p className="absolute inset-x-4 top-1/3 rounded-xl bg-black/70 p-4 text-center text-white">
            {err}
          </p>
        )}
      </div>
      <div className="safe-bottom space-y-3 bg-black p-4 text-white">
        {ghostUrl && (
          <label className="flex items-center gap-3 text-sm">
            Fantasma
            <input
              type="range"
              min={0}
              max={0.7}
              step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(Number(e.target.value))}
              className="flex-1"
            />
          </label>
        )}
        <div className="flex items-center justify-between">
          <button className="btn-ghost btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="h-20 w-20 rounded-full border-4 border-white bg-white/20"
            aria-label="Tomar foto"
            onClick={() => (timer ? setCount(timer) : shoot())}
            disabled={!!err}
          />
          <div className="flex flex-col gap-1">
            <button
              className="btn-ghost btn-sm"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            >
              Girar
            </button>
            <button
              className="btn-ghost btn-sm"
              onClick={() => setTimer((t) => (t === 0 ? 5 : t === 5 ? 10 : 0))}
              aria-label="Temporizador"
            >
              {timer ? `${timer} s` : 'Sin timer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Comparator({ photos }: { photos: Photo[] }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(photos.length - 1);
  const [pos, setPos] = useState(50);
  useEffect(() => {
    setA(0);
    setB(photos.length - 1);
  }, [photos.length]);
  const pa = photos[Math.min(a, photos.length - 1)];
  const pb = photos[Math.min(b, photos.length - 1)];
  const ua = useObjectUrl(pa?.blob);
  const ub = useObjectUrl(pb?.blob);
  if (!pa || !pb) return null;
  const label = (p: Photo) => `${formatDate(p.date)}${p.weightKg ? ` · ${fmtKg(p.weightKg)} kg` : ''}`;
  return (
    <Section title="Comparar">
      <div className="grid grid-cols-2 gap-2 text-sm">
        <select
          className="field"
          value={a}
          onChange={(e) => setA(Number(e.target.value))}
          aria-label="Foto de antes"
        >
          {photos.map((p, i) => (
            <option key={p.id} value={i}>
              Antes: {label(p)}
            </option>
          ))}
        </select>
        <select
          className="field"
          value={b}
          onChange={(e) => setB(Number(e.target.value))}
          aria-label="Foto de después"
        >
          {photos.map((p, i) => (
            <option key={p.id} value={i}>
              Después: {label(p)}
            </option>
          ))}
        </select>
      </div>
      <div className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-xl bg-surface">
        <img src={ub} alt={`Después, ${label(pb)}`} className="absolute inset-0 h-full w-full object-cover" />
        <img
          src={ua}
          alt={`Antes, ${label(pa)}`}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
        />
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pos}%` }} />
        <span className="num absolute left-2 top-2 rounded bg-black/60 px-2 py-1 text-xs text-white">
          {label(pa)}
        </span>
        <span className="num absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-xs text-white">
          {label(pb)}
        </span>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <span className="sr-only">Deslizador antes y después</span>
        Antes
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          className="flex-1"
        />
        Después
      </label>
    </Section>
  );
}
