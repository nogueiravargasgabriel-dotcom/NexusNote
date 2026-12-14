(function (root) {
  "use strict";
  const ADMIN_EMAIL = "laboratoriocosmicoedu@gmail.com";
  function normalizeCode(value) {
    const code = String(value || "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(code)) {
      throw new Error("O código deve ter de 3 a 32 caracteres: letras sem acento, números, ponto, hífen ou sublinhado.");
    }
    return code;
  }
  function codeEmail(value) { return `${normalizeCode(value)}@nexusnote.local`; }
  function canAdmin(user) {
    return !!user?.email_confirmed_at && String(user?.email || "").toLowerCase() === ADMIN_EMAIL;
  }
  function validPassword(value) {
    return typeof value === "string" && value.length >= 8 && value.length <= 128;
  }
  const api = { ADMIN_EMAIL, normalizeCode, codeEmail, canAdmin, validPassword };
  if (typeof module !== "undefined") module.exports = api;
  root.NexusAdminRules = api;
})(typeof window !== "undefined" ? window : globalThis);
