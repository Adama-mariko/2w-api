/** Construit un identifiant lisible : formatCode("2W-WW", 1) donne "2W-WW001". */
export function formatCode(prefix: string, sequence: number): string {
  return `${prefix}${String(sequence).padStart(3, "0")}`
}

/** Réduit les espaces multiples et retire ceux des extrémités. */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim()
}

/** Montant lisible : formatAmount(5000) donne "5 000 FCFA". */
export function formatAmount(amount: number): string {
  return `${String(Math.trunc(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`
}
