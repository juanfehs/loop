/**
 * Un número que rueda hasta su valor, dígito por dígito. Las cifras se dibujan con CSS (`.roll`): en el
 * texto de la página solo está el valor final, y es lo único que leen un lector de pantalla y las pruebas.
 */
export function Num({ children: text }: { children: string }) {
  const chars = [...text];
  return (
    <span className="relative inline-block whitespace-nowrap">
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {chars.map((c, i) => {
          // Desde la derecha: al pasar de 9.5 a 10.5, las unidades siguen siendo las mismas.
          const key = chars.length - i;
          return /\d/.test(c) ? (
            <span key={key} className="roll" style={{ ['--d' as string]: c }} />
          ) : (
            <span key={key} className="roll-char" data-c={c} />
          );
        })}
      </span>
    </span>
  );
}
