/** Blends two #RRGGBB colors: `amount` 0 is all `a`, 1 is all `b`. */
export function mix(a: string, b: string, amount: number) {
  const channel = (start: number) =>
    Math.round(
      parseInt(a.slice(start, start + 2), 16) * (1 - amount) +
        parseInt(b.slice(start, start + 2), 16) * amount,
    )
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
