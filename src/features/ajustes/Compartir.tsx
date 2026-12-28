import { useState } from 'react';
import { AndroidSteps, IosSteps } from '../../app/InstallGuide';
import { APP_URL, copyLink } from '../../app/install';
import { Section, toast } from '../../ui/ui';

/** Comparte la app, no a la persona: solo sale el enlace. */
export function Compartir() {
  const [phone, setPhone] = useState<'android' | 'iphone'>('android');
  const send = async () => {
    if (!navigator.share) return copy();
    try {
      await navigator.share({
        title: 'Loop',
        text: 'Loop arma tu rutina con tus días, tu tiempo y tu equipo. Gratis y sin cuenta.',
        url: APP_URL,
      });
    } catch (e) {
      // Cerrar el menú de compartir no es un error.
      if ((e as Error).name !== 'AbortError') await copy();
    }
  };
  const copy = async () => toast((await copyLink()) ? 'Enlace copiado' : `Cópialo a mano: ${APP_URL}`);
  return (
    <>
      <Section title="Invita a alguien">
        <p className="text-sm">
          Se comparte solo el enlace. Cada persona crea su propia rutina y tus datos no salen de tu teléfono.
        </p>
        <img
          src={`${import.meta.env.BASE_URL}icons/qr.svg`}
          alt={`Código QR de ${APP_URL}`}
          className="mx-auto h-48 w-48 rounded-2xl bg-white p-3"
        />
        <p className="text-center text-sm text-muted">Que lo lea con la cámara, o envíaselo.</p>
        <button className="btn-primary w-full" onClick={send}>
          Enviar enlace
        </button>
        <button className="btn-ghost w-full" onClick={copy}>
          Copiar enlace
        </button>
      </Section>
      <Section title="Cómo se instala">
        <div className="segmented" role="radiogroup" aria-label="Teléfono">
          {(['android', 'iphone'] as const).map((p) => (
            <button key={p} role="radio" aria-checked={phone === p} onClick={() => setPhone(p)}>
              {p === 'android' ? 'Android' : 'iPhone'}
            </button>
          ))}
        </div>
        {phone === 'android' ? <AndroidSteps /> : <IosSteps />}
      </Section>
    </>
  );
}
