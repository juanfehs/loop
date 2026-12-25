import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../data/db';
import { inRange, parseNum } from '../../domain/dates';
import { NumberInput, toast } from '../../ui/ui';

interface OffProduct {
  name: string;
  proteinPer100: number;
  kcalPer100?: number;
}

/** Consulta Open Food Facts. Solo envía el código de barras. */
export async function fetchOff(code: string): Promise<OffProduct | null> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_es,nutriments`,
  );
  if (!res.ok) return null;
  const j = await res.json();
  if (j.status !== 1 || !j.product) return null;
  const n = j.product.nutriments ?? {};
  const p = Number(n.proteins_100g);
  if (!Number.isFinite(p)) return null;
  const k = Number(n['energy-kcal_100g']);
  return {
    name: j.product.product_name_es || j.product.product_name || `Producto ${code}`,
    proteinPer100: p,
    kcalPer100: Number.isFinite(k) ? k : undefined,
  };
}

export default function Scanner({ onDone }: { onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('Apunta la cámara al código de barras.');
  const [product, setProduct] = useState<OffProduct | null>(null);
  const [grams, setGrams] = useState('100');
  const [scanning, setScanning] = useState(true);
  const pending = useLiveQuery(() => db.foods.filter((f) => !!f.pending).toArray(), []) ?? [];

  useEffect(() => {
    if (!scanning) return;
    let stop = () => {};
    let cancelled = false;
    (async () => {
      try {
        const BD = (
          window as unknown as {
            BarcodeDetector?: new (o: unknown) => {
              detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
            };
          }
        ).BarcodeDetector;
        if (BD) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (cancelled) return stream.getTracks().forEach((t) => t.stop());
          video.current!.srcObject = stream;
          await video.current!.play();
          const det = new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
          let running = true;
          stop = () => {
            running = false;
            stream.getTracks().forEach((t) => t.stop());
          };
          const loop = async () => {
            if (!running) return;
            try {
              const r = await det.detect(video.current!);
              if (r[0]?.rawValue) {
                setCode(r[0].rawValue);
                setScanning(false);
                return;
              }
            } catch {
              /* sigue */
            }
            requestAnimationFrame(() => void loop());
          };
          void loop();
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoDevice(undefined, video.current!, (res) => {
            if (res) {
              setCode(res.getText());
              setScanning(false);
            }
          });
          stop = () => controls.stop();
          if (cancelled) stop();
        }
      } catch {
        setStatus('No pude abrir la cámara. Escribe el código a mano.');
        setScanning(false);
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [scanning]);

  useEffect(() => {
    if (!code || code.length < 8) return;
    setStatus('Buscando en Open Food Facts…');
    fetchOff(code)
      .then((p) => {
        if (p) {
          setProduct(p);
          setStatus('');
        } else setStatus('No está en Open Food Facts o no trae proteína. Créalo a mano en la pestaña Crear.');
      })
      .catch(() => setStatus('Sin internet. Puedes guardar el código y completarlo luego.'));
  }, [code]);

  const savePending = async () => {
    await db.foods.add({
      name: `Código ${code}`,
      portion: 'por completar',
      proteinG: 0,
      source: 'openfoodfacts',
      barcode: code,
      pending: true,
      createdAt: Date.now(),
    });
    toast('Código guardado para completar luego');
    onDone();
  };

  const retryPending = async () => {
    let ok = 0;
    for (const f of pending) {
      try {
        const p = await fetchOff(f.barcode!);
        if (p) {
          await db.foods.update(f.id!, {
            name: p.name,
            portion: '100 g',
            proteinG: Math.round(p.proteinPer100 * 10) / 10,
            kcal: p.kcalPer100 ? Math.round(p.kcalPer100) : undefined,
            per100: { proteinG: p.proteinPer100, kcal: p.kcalPer100 },
            pending: false,
          });
          ok++;
        }
      } catch {
        /* sigue sin internet */
      }
    }
    toast(ok ? `${ok} alimento(s) completados` : 'No se pudo completar ninguno');
  };

  return (
    <div className="space-y-3">
      {scanning && (
        <video
          ref={video}
          className="aspect-video w-full rounded-xl bg-black object-cover"
          muted
          playsInline
        />
      )}
      {status && (
        <p className="text-sm text-muted" role="status">
          {status}
        </p>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <NumberInput label="Código de barras" value={code} onChange={setCode} />
        </div>
        {!scanning && (
          <button
            className="btn-ghost"
            onClick={() => {
              setProduct(null);
              setCode('');
              setScanning(true);
            }}
          >
            Escanear
          </button>
        )}
      </div>
      {product && (
        <div className="space-y-2 rounded-2xl bg-surface p-3">
          <p className="font-semibold">{product.name}</p>
          <p className="num text-sm text-muted">
            {product.proteinPer100} g de proteína
            {product.kcalPer100 ? ` · ${Math.round(product.kcalPer100)} kcal` : ''} por 100 g · fuente: Open
            Food Facts
          </p>
          <NumberInput label="Tu porción" suffix="g" value={grams} onChange={setGrams} />
          <button
            className="btn-primary w-full"
            onClick={async () => {
              const g = parseNum(grams);
              if (!inRange(g, 1, 2000)) return toast('Escribe entre 1 y 2000 g');
              await db.foods.add({
                name: product.name,
                portion: `${g} g`,
                proteinG: Math.round(((product.proteinPer100 * g) / 100) * 10) / 10,
                kcal: product.kcalPer100 ? Math.round((product.kcalPer100 * g) / 100) : undefined,
                source: 'openfoodfacts',
                barcode: code,
                per100: { proteinG: product.proteinPer100, kcal: product.kcalPer100 },
                favorite: true,
                createdAt: Date.now(),
              });
              toast('Guardado en tu biblioteca');
              onDone();
            }}
          >
            Guardar en mi biblioteca
          </button>
        </div>
      )}
      {code.length >= 8 && !product && (
        <button className="btn-ghost w-full" onClick={savePending}>
          Guardar código para completar luego
        </button>
      )}
      {pending.length > 0 && (
        <button className="btn-ghost w-full" onClick={retryPending}>
          Completar {pending.length} pendiente(s)
        </button>
      )}
    </div>
  );
}
