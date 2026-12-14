(function () {
  "use strict";
  let snapshot = null;
  let busy = false;
  let generation = 0;
  const el = id => document.getElementById(id);
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[c]));
  const status = (id, value) => { if (el(id)) el(id).textContent = value; };
  async function call(body) {
    const session = await window.supabaseClient.auth.getSession();
    if (!window.NexusAdminRules.canAdmin(session.data?.session?.user)) throw new Error("Entre na conta de administrador autorizada.");
    const result = await window.supabaseClient.functions.invoke("nexusnote-admin", { body });
    if (result.error) {
      let message = "Não foi possível acessar a administração. Verifique se a função nexusnote-admin foi publicada.";
      if (result.error.context && typeof result.error.context.json === "function") {
        try { const data = await result.error.context.json(); message = data.error || message; } catch (_) { /* Keep the actionable message. */ }
      } else if (result.error.message) message = result.error.message;
      throw new Error(message);
    }
    if (result.data?.error) throw new Error(result.data.error);
    return result.data;
  }
  function table(list, actions = false) {
    if (!list.length) return '<div class="admin-empty">Nenhum estudante encontrado.</div>';
    return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Estudante</th><th>Código</th><th>Turma</th><th>${actions ? "Acesso" : "Cadastro"}</th></tr></thead><tbody>${list.map(s => `<tr><td><div class="admin-student-cell"><span class="admin-avatar" aria-hidden="true">${safe(s.full_name.slice(0, 1).toUpperCase())}</span><div><strong>${safe(s.full_name)}</strong><small>${safe(s.email || "Acesso por código")}</small></div></div></td><td>${safe(s.code || "Acesso por e-mail")}</td><td><span class="admin-badge">${safe(s.class_name || "Sem turma")}</span></td><td>${actions ? `<button type="button" class="outline-button" data-admin-reset="${safe(s.id)}" aria-label="Redefinir senha de ${safe(s.full_name)}">Redefinir senha</button>` : safe(new Date(s.created_at).toLocaleDateString("pt-BR"))}</td></tr>`).join("")}</tbody></table></div>`;
  }
  function renderStudents() {
    if (!snapshot) return;
    const query = (el("admin-search").value || "").toLocaleLowerCase("pt-BR");
    const classId = el("admin-class-filter").value;
    const list = snapshot.students.filter(s => `${s.full_name} ${s.code} ${s.email}`.toLocaleLowerCase("pt-BR").includes(query) && (!classId || (classId === "none" ? !s.class_id : s.class_id === classId)));
    el("admin-students").innerHTML = table(list, true);
  }
  function render() {
    if (!snapshot) return;
    status("admin-student-count", snapshot.students.length);
    status("admin-class-count", snapshot.classes.length);
    status("admin-notebook-count", snapshot.notebook_count);
    status("admin-submission-count", snapshot.submission_count);
    const options = snapshot.classes.map(c => `<option value="${safe(c.id)}">${safe(c.name)}</option>`).join("");
    const filter = el("admin-class-filter").value;
    el("admin-class-filter").innerHTML = '<option value="">Todas as turmas</option><option value="none">Sem turma</option>' + options;
    if ([...el("admin-class-filter").options].some(o => o.value === filter)) el("admin-class-filter").value = filter;
    el("admin-student-class").innerHTML = '<option value="">Selecione uma turma</option>' + options;
    renderStudents();
    el("admin-recent").innerHTML = table([...snapshot.students].sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, 5));
    const distribution = snapshot.classes.map(c => ({ name: c.name, count: snapshot.students.filter(s => s.class_id === c.id).length }));
    const unassigned = snapshot.students.filter(s => !s.class_id).length;
    if (unassigned) distribution.push({ name: "Sem turma", count: unassigned });
    const max = Math.max(1, ...distribution.map(c => c.count));
    el("admin-distribution").innerHTML = distribution.length ? distribution.map(c => `<div class="admin-bar-row"><div class="admin-bar-caption"><strong>${safe(c.name)}</strong><span>${c.count} estudante${c.count === 1 ? "" : "s"}</span></div><div class="admin-bar"><span style="width:${c.count / max * 100}%"></span></div></div>`).join("") : '<div class="admin-empty">Cadastre uma turma para começar.</div>';
    el("admin-classes").innerHTML = snapshot.classes.length ? snapshot.classes.map(c => `<article class="admin-class-card"><span aria-hidden="true">▤</span><h3>${safe(c.name)}</h3><p>${safe(c.description || "Sem descrição.")}</p><small>${snapshot.students.filter(s => s.class_id === c.id).length} estudante(s)</small></article>`).join("") : '<div class="admin-empty">Nenhuma turma cadastrada.</div>';
  }
  async function load() {
    if (busy) return;
    const current = generation;
    busy = true;
    el("admin-refresh").disabled = true;
    status("admin-status", "Consultando dados...");
    try {
      const data = await call({ action: "dashboard" });
      if (current !== generation) return;
      snapshot = data;
      render();
      status("admin-status", "Dados atualizados.");
    } catch (error) {
      if (current === generation) {
        snapshot = null;
        clearView();
        status("admin-status", error.message);
      }
    } finally { if (current === generation) { busy = false; el("admin-refresh").disabled = false; } }
  }
  function tab(name) {
    const titles = { overview: "Visão geral", students: "Estudantes", classes: "Turmas" };
    if (!titles[name]) return;
    document.querySelectorAll("[data-admin-panel]").forEach(p => { p.hidden = p.dataset.adminPanel !== name; });
    document.querySelectorAll(".admin-sidebar [data-admin-tab]").forEach(b => { b.classList.toggle("active", b.dataset.adminTab === name); if (b.dataset.adminTab === name) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    status("admin-title", titles[name]);
  }
  function open(kind) {
    if (!snapshot) { status("admin-status", "Atualize os dados antes de cadastrar."); return; }
    if (kind === "student" && !snapshot.classes.length) { tab("classes"); status("admin-status", "Cadastre uma turma antes do estudante."); return; }
    el(`admin-${kind}-form`).reset();
    status(`admin-${kind}-status`, "");
    el(`admin-${kind}-dialog`).showModal();
  }
  async function save(event, kind, body) {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    const current = generation;
    submit.disabled = true;
    status(`admin-${kind}-status`, "Salvando...");
    try {
      await call(body);
      if (current !== generation) return;
      form.reset();
      el(`admin-${kind}-dialog`).close();
      await load();
      if (snapshot) status("admin-status", kind === "reset" ? "Senha redefinida. Entregue a nova senha ao estudante." : "Cadastro realizado.");
    } catch (error) { if (current === generation) status(`admin-${kind}-status`, error.message); }
    finally { submit.disabled = false; }
  }
  function clearView() {
    for (const id of ["admin-student-count","admin-class-count","admin-notebook-count","admin-submission-count"]) status(id, "—");
    for (const id of ["admin-distribution","admin-recent","admin-students","admin-classes"]) if (el(id)) el(id).innerHTML = "";
    el("admin-class-filter").innerHTML = '<option value="">Todas as turmas</option><option value="none">Sem turma</option>';
    el("admin-student-class").innerHTML = '<option value="">Selecione uma turma</option>';
  }
  function clear() {
    generation++;
    snapshot = null;
    busy = false;
    clearView();
    el("admin-refresh").disabled = false;
    status("admin-status", "");
    status("admin-reset-name", "");
    for (const kind of ["student", "class", "reset"]) { el(`admin-${kind}-dialog`).close(); el(`admin-${kind}-form`).reset(); }
    tab("overview");
  }
  document.addEventListener("DOMContentLoaded", () => {
    tab("overview");
    el("admin-refresh").addEventListener("click", load);
    document.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (!button) return;
      if (button.dataset.adminTab) tab(button.dataset.adminTab);
      if (button.dataset.adminOpen) open(button.dataset.adminOpen);
      if (button.hasAttribute("data-admin-close")) { const dialog = button.closest("dialog"); dialog.close(); dialog.querySelector("form").reset(); }
      if (button.dataset.adminReset && snapshot) {
        const student = snapshot.students.find(s => s.id === button.dataset.adminReset);
        if (!student) return;
        el("admin-reset-form").reset();
        status("admin-reset-name", student.full_name);
        el("admin-reset-id").value = student.id;
        status("admin-reset-status", "");
        el("admin-reset-dialog").showModal();
      }
    });
    document.querySelectorAll(".admin-dialog").forEach(dialog => dialog.addEventListener("close", () => dialog.querySelector("form").reset()));
    el("admin-search").addEventListener("input", renderStudents);
    el("admin-class-filter").addEventListener("change", renderStudents);
    el("admin-student-form").addEventListener("submit", event => save(event, "student", { action: "create-student", name: el("admin-student-name").value.trim(), code: el("admin-student-code").value.trim(), class_id: el("admin-student-class").value, password: el("admin-student-password").value }));
    el("admin-class-form").addEventListener("submit", event => save(event, "class", { action: "create-class", name: el("admin-class-name").value.trim(), description: el("admin-class-description").value.trim() }));
    el("admin-reset-form").addEventListener("submit", event => {
      if (!el("admin-reset-confirm").checked) { event.preventDefault(); return; }
      save(event, "reset", { action: "reset-password", student_id: el("admin-reset-id").value, password: el("admin-reset-password").value });
    });
  });
  window.NexusAdmin = { load, clear, tab };
})();
