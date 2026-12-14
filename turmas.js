"use strict";

/* ==========================================================================
   NexusNote · turmas.js
   Consulta de turmas administradas, escolha da turma pelo estudante, filtro da análise
   e correção da turma de um envio pelo professor.
   Carregue ANTES do app.js. As funções usam helpers do app.js ($, text,
   escapeHtml, escapeAttribute, showToast, state) apenas no momento da chamada.
   ========================================================================== */

const CLASSES_TABLE = "classes";
const NO_CLASS_FILTER = "__sem_turma__";

const classStore = {
  list: [],
  loaded: false,
  busy: false
};

function classesAvailable() {
  return classStore.list.length > 0;
}

function sortClasses(list) {
  return [...list].sort((a, b) =>
    String(a.name).localeCompare(String(b.name), "pt-BR", { numeric: true })
  );
}

async function fetchClasses() {
  const response = await window.supabaseClient
    .from(CLASSES_TABLE)
    .select("*")
    .order("name", { ascending: true });

  if (response.error) {
    console.error(response.error);
    classStore.list = [];
    return false;
  }

  classStore.list = sortClasses(response.data || []);
  classStore.loaded = true;
  return true;
}

/* ---------- Professor: turmas da administração ---------- */

async function callTeacherService(body) {
  const result = await window.supabaseClient.functions.invoke("nexusnote-admin", { body });
  if (result.error) {
    let message = "Não foi possível consultar a administração. Tente atualizar as turmas.";
    if (result.error.context?.json) {
      try { message = (await result.error.context.json()).error || message; } catch (_) { /* Keep safe fallback. */ }
    }
    throw new Error(message);
  }
  if (result.data?.error) throw new Error(result.data.error);
  return result.data;
}

async function loadClasses() {
  classStore.loaded = false;
  classStore.list = [];
  try {
    const data = await callTeacherService({ action: "teacher-classes" });
    classStore.list = sortClasses(data.classes || []);
    classStore.loaded = true;
    text("#class-status", classStore.list.length ? "Turmas atualizadas." : "Peça ao administrador para cadastrar uma turma.");
  } catch (error) {
    text("#class-status", error.message);
  }

  renderClassList();
  renderClassFilter();
  renderClassDatalist();
}

function renderClassList() {
  const target = $("#class-list");
  if (!target) return;

  target.innerHTML = classStore.list.length
    ? classStore.list.map(item => `
        <div class="class-chip">
          <strong>${escapeHtml(item.name)}</strong>
          ${item.description ? `<small>${escapeHtml(item.description)}</small>` : ""}
        </div>
      `).join("")
    : `<div class="empty-state">Nenhuma turma cadastrada.</div>`;
}

function renderClassDatalist() {
  const select = $("#notebook-class");
  if (!select) return;
  const previous = select.value;
  select.innerHTML = '<option value="">Selecione uma turma cadastrada</option>' + classStore.list
    .map(item => `<option value="${escapeAttribute(item.id)}">${escapeHtml(item.name)}</option>`).join("");
  if (classStore.list.some(item => String(item.id) === previous)) select.value = previous;
}

function renderClassFilter() {
  const select = $("#analysis-class");
  if (!select) return;

  const previous = select.value;

  select.innerHTML = `
    <option value="">Todas as turmas</option>
    ${classStore.list.map(item => `
      <option value="${escapeAttribute(item.id)}">${escapeHtml(item.name)}</option>
    `).join("")}
    <option value="${NO_CLASS_FILTER}">Sem turma</option>
  `;

  if ([...select.options].some(option => option.value === previous)) {
    select.value = previous;
  }
}

/* ---------- Análise: filtro e correção ---------- */

function submissionClassName(item) {
  if (item.class_id) {
    const found = classStore.list.find(entry => String(entry.id) === String(item.class_id));
    if (found) return found.name;
  }

  return item.class_name || "";
}

function filterSubmissionsByClass(submissions) {
  const filter = $("#analysis-class")?.value || "";
  if (!filter) return submissions;

  if (filter === NO_CLASS_FILTER) {
    return submissions.filter(item => !item.class_id);
  }

  return submissions.filter(item => String(item.class_id) === String(filter));
}

function refreshAnalysisView() {
  if (typeof renderAnalysis !== "function") return;
  renderAnalysis(filterSubmissionsByClass(state.submissions || []));
}

function renderSubmissionClassCell(item) {
  const current = item.class_id ? String(item.class_id) : "";
  const orphanName = !current && item.class_name ? item.class_name : "";

  return `
    <select class="class-select-inline" data-submission-class="${escapeAttribute(item.id)}" aria-label="Alterar turma do envio">
      <option value="">${orphanName ? escapeHtml(`${orphanName} (não cadastrada)`) : "Sem turma"}</option>
      ${classStore.list.map(entry => `
        <option value="${escapeAttribute(entry.id)}" ${String(entry.id) === current ? "selected" : ""}>
          ${escapeHtml(entry.name)}
        </option>
      `).join("")}
    </select>
  `;
}

async function changeSubmissionClass(select) {
  const submissionId = select.dataset.submissionClass;
  const classId = select.value || null;
  const chosen = classStore.list.find(entry => String(entry.id) === String(classId));
  const submission = (state.submissions || []).find(item => String(item.id) === String(submissionId));
  const previous = submission?.class_id || "";

  select.disabled = true;

  const response = await window.supabaseClient
    .from(SUBMISSIONS_TABLE)
    .update({ class_id: classId, class_name: chosen ? chosen.name : null })
    .eq("id", submissionId)
    .select("id");

  select.disabled = false;

  if (response.error || !response.data?.length) {
    console.error(response.error);
    select.value = previous;
    showToast("Não foi possível alterar a turma deste envio.");
    return;
  }

  if (submission) {
    submission.class_id = classId;
    submission.class_name = chosen ? chosen.name : null;
  }

  showToast(chosen ? `Envio movido para ${chosen.name}.` : "Envio ficou sem turma.");
  refreshAnalysisView();
}

/* ---------- Estudante: escolha da turma ---------- */

async function loadStudentClassOptions() {
  const select = $("#student-class");
  if (!select) return;

  await fetchClasses();

  const saved = localStorage.getItem("nexusnote-student-class") || "";

  select.innerHTML = `
    <option value="">${classStore.list.length ? "Selecione sua turma" : "Nenhuma turma cadastrada"}</option>
    ${classStore.list.map(item => `
      <option value="${escapeAttribute(item.id)}">${escapeHtml(item.name)}</option>
    `).join("")}
  `;

  if (classStore.list.some(item => String(item.id) === saved)) {
    select.value = saved;
  }
}

function getSelectedStudentClass() {
  const id = $("#student-class")?.value || "";
  const found = classStore.list.find(item => String(item.id) === id);

  return found
    ? { id: found.id, name: found.name }
    : { id: null, name: null };
}

/* ---------- Eventos ---------- */

function bindClasses() {
  $("#class-refresh")?.addEventListener("click", loadClasses);
  $("#analysis-class")?.addEventListener("change", refreshAnalysisView);

  $("#student-class")?.addEventListener("change", event => {
    localStorage.setItem("nexusnote-student-class", event.target.value);
  });

  document.addEventListener("change", event => {
    const select = event.target.closest("[data-submission-class]");
    if (select) changeSubmissionClass(select);
  });
}
