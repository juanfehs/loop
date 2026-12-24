import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useBottleMl, useProgram, useSport, useToday } from '../../app/context';
import { withSinEquipo } from '../../data/sinEquipo';
import { db } from '../../data/db';
import { addWater, patchDaily, saveEstimatedFood, saveSleep, undoWater } from '../../data/repo';
import { commandLabel, parseCommand, type Command, type FormKind } from '../../domain/command';
import { estimateText } from '../../domain/estimate';
import { Icon, toast } from '../../ui/ui';
import { useUserFoods } from './FoodLog';

/**
 * Escribes lo que hiciste o lo que buscas. Antes de guardar, un botón dice qué entendió;
 * si no entiende, lo dice y no guarda nada.
 */
export function CommandInput({
  autoFocus,
  onOpen,
  onDone,
}: {
  autoFocus: boolean;
  onOpen: (kind: FormKind, text?: string) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState('');
  const today = useToday();
  const nav = useNavigate();
  const program = useProgram();
  const bottleMl = useBottleMl();
  const sport = useSport();
  const foods = useUserFoods();
  const sleepTarget = program.targets.sleepH[0];
  const exercises = useMemo(() => Object.values(withSinEquipo(program.exercises)), [program]);
  const cmd = useMemo(
    () =>
      parseCommand(text, {
        bottleMl,
        sport: sport.on ? sport.name : '',
        exercises,
        isFood: (t) => estimateText(t, foods).items.length > 0,
      }),
    [text, bottleMl, sport.on, sport.name, exercises, foods],
  );

  const run = async (c: Command) => {
    switch (c.do) {
      case 'abrir':
        return onOpen(c.kind);
      case 'comida':
        return onOpen('comida', c.text);
      case 'ir':
        onDone();
        return nav(c.to);
      case 'agua':
        await addWater(today, c.ml);
        toast(`+${c.ml} ml de agua`, { label: 'Deshacer', run: () => void undoWater(today) });
        break;
      case 'proteina': {
        const id = await saveEstimatedFood(today, {
          text: `${c.g} g de proteína`,
          proteinG: c.g,
          items: [],
          veg: false,
        });
        toast(`+${c.g} g de proteína`, { label: 'Deshacer', run: () => void db.foodEntries.delete(id) });
        break;
      }
      case 'creatina':
        await patchDaily(today, { creatine: true });
        toast('Creatina registrada', {
          label: 'Deshacer',
          run: () => void patchDaily(today, { creatine: false }),
        });
        break;
      case 'peso': {
        const before = (await db.dailyLogs.get(today))?.weightKg;
        await patchDaily(today, { weightKg: c.kg });
        toast(`Peso: ${c.kg} kg`, {
          label: 'Deshacer',
          run: () => void patchDaily(today, { weightKg: before }),
        });
        break;
      }
      case 'sueño': {
        const d = await db.dailyLogs.get(today);
        const ck = await db.checkins.get(today);
        await saveSleep(today, { sleepH: c.h, bedTime: undefined, wakeTime: undefined }, sleepTarget);
        toast(`Sueño: ${c.h} h${ck ? ' · check-in actualizado' : ''}`, {
          label: 'Deshacer',
          run: async () => {
            await patchDaily(today, { sleepH: d?.sleepH, bedTime: d?.bedTime, wakeTime: d?.wakeTime });
            if (ck) await db.checkins.put(ck);
          },
        });
        break;
      }
    }
    onDone();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (cmd) void run(cmd);
      }}
    >
      <input
        className="field !py-4"
        aria-label="Registra o busca algo"
        placeholder="600 ml de agua, dormí 7 h, sentadilla…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoComplete="off"
        enterKeyHint="go"
        data-autofocus={autoFocus || undefined}
      />
      <div aria-live="polite">
        {text.trim() !== '' &&
          (cmd ? (
            <button type="submit" className="btn-primary mt-2 w-full">
              {commandLabel(cmd)} <Icon name="next" size={18} />
            </button>
          ) : (
            <p className="mt-2 text-sm text-muted">
              No lo entiendo todavía. Prueba con «600 ml de agua», «30 g de proteína» o elige abajo.
            </p>
          ))}
      </div>
    </form>
  );
}
