/** Megayachts Fibramar has worked on. Length, yard and year are public data; beam is only a drawing proportion. */
export const FLEET = [
  { name: 'AL LUSAIL', loa: 123, yard: 'Lürssen', year: 2017, beam: 19 },
  { name: 'SHODAN', loa: 90, yard: 'Oceanco', year: 2019, beam: 15 },
  { name: 'AVANTAGE', loa: 87, yard: 'Lürssen', year: 2020, beam: 14.6 },
  { name: 'QUATTROELLE', loa: 86, yard: 'Lürssen', year: 2013, beam: 14.4 },
  { name: 'SOLANDGE', loa: 85, yard: 'Lürssen', year: 2013, beam: 14.2 },
] as const;

/** Names as listed on Fibramar's own clients page (fibramartarraco.com/clientes). */
export const CLIENTS = ['Lady Tatiana', 'Katara II', 'Fortuny', 'Sundara', 'Hetairos', 'Callisto', 'Forever One', 'Fancy One', 'Menura', 'Psyrax', 'Tiziana', 'Emotion', 'Sinera', 'Syl', 'Zig Zag', 'Tres Llops', 'Hellix', 'Marseille'];

const n = (v: number) => +v.toFixed(2);

/** Plan view of a displacement hull, stern at x = 0 and bow at x = l, in metres. */
export function hullPlan(l: number, b: number) {
  const x = (f: number) => n(l * f);
  const y = (f: number) => n(b * f);
  return {
    hull: `M0,${y(0.27)}Q0,${y(0.13)} ${x(0.03)},${y(0.1)}C${x(0.2)},${y(0.015)} ${x(0.46)},0 ${x(0.64)},${y(0.03)}C${x(0.82)},${y(0.08)} ${x(0.95)},${y(0.32)} ${x(1)},${y(0.5)}C${x(0.95)},${y(0.68)} ${x(0.82)},${y(0.92)} ${x(0.64)},${y(0.97)}C${x(0.46)},${y(1)} ${x(0.2)},${y(0.985)} ${x(0.03)},${y(0.9)}Q0,${y(0.87)} 0,${y(0.73)}Z`,
    house: `M${x(0.13)},${y(0.2)}C${x(0.3)},${y(0.13)} ${x(0.5)},${y(0.13)} ${x(0.62)},${y(0.19)}C${x(0.7)},${y(0.25)} ${x(0.735)},${y(0.38)} ${x(0.735)},${y(0.5)}C${x(0.735)},${y(0.62)} ${x(0.7)},${y(0.75)} ${x(0.62)},${y(0.81)}C${x(0.5)},${y(0.87)} ${x(0.3)},${y(0.87)} ${x(0.13)},${y(0.8)}Z`,
    pad: { cx: x(0.83), cy: y(0.5), r: y(0.22) },
    swim: `M${x(0.045)},${y(0.16)}V${y(0.84)}`,
  };
}
