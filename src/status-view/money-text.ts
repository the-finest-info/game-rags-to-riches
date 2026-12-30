const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** E.g. "$1,234.50". */
export function moneyText(cents: number): string {
  return dollars.format(cents / 100);
}
