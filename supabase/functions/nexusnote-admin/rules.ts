export const ADMIN_EMAIL = "laboratoriocosmicoedu@gmail.com";
export function canAdmin(user: { email?: string; email_confirmed_at?: string }) {
  return !!user.email_confirmed_at && user.email?.toLowerCase() === ADMIN_EMAIL;
}
export function normalizeCode(value: unknown) {
  if (typeof value !== "string") throw new Error("Informe o código do estudante.");
  const code = value.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(code)) throw new Error("Código inválido: use de 3 a 32 letras sem acento, números, ponto, hífen ou sublinhado.");
  return code;
}
export function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 128;
}
export function studentEmail(code: unknown) { return `${normalizeCode(code)}@nexusnote.local`; }
