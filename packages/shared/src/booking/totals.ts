/** Price and duration of a set of services. Prices add up in integer paisa, so no float error. */
export function sumServices(items: readonly { price: number; durationMin: number }[]): {
  totalPrice: number;
  durationMin: number;
} {
  let paisa = 0;
  let durationMin = 0;
  for (const item of items) {
    paisa += Math.round(item.price * 100);
    durationMin += item.durationMin;
  }
  return { totalPrice: paisa / 100, durationMin };
}
