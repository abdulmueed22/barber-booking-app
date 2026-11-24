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

const wholeFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const paisaFormat = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "PKR 1,200" (whole rupees) or "PKR 1,200.50". Shared by the web UI and the API's emails. */
export function formatPrice(value: number): string {
  return `PKR ${(Number.isInteger(value) ? wholeFormat : paisaFormat).format(value)}`;
}
