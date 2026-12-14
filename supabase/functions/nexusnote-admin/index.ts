import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { canAdmin, normalizeCode, studentEmail, validPassword } from "./rules.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function message(error: { message?: string }) { return error.message || "Falha no serviço de administração."; }
const STUDENT_RESET_PASSWORD = "nexuscosmico123";
function uuid(value: unknown): value is string { return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value); }

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return response({ error: "Método não permitido." }, 405);
  const auth = request.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ") || !auth.slice(7)) return response({ error: "Entre na conta de administrador." }, 401);
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key || !anon) return response({ error: "A administração ainda não está configurada." }, 503);
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: identity, error: identityError } = await admin.auth.getUser(auth.slice(7));
  if (identityError || !identity.user) return response({ error: "Sua sessão expirou. Entre novamente." }, 401);
  const caller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  try {
    if (Number(request.headers.get("content-length") || 0) > 1048576) return response({ error: "Pedido muito grande." }, 413);
    const raw = await request.text();
    if (raw.length > 1048576) return response({ error: "Pedido muito grande." }, 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return response({ error: "Pedido inválido." }, 400);
    const isAdmin = canAdmin(identity.user);
    if (["teacher-classes", "save-notebook"].includes(body.action)) {
      const profile = await caller.from("profiles").select("role").eq("id", identity.user.id).maybeSingle();
      if (profile.error) return response({ error: "Não foi possível verificar o acesso docente." }, 502);
      if (!isAdmin && !["teacher", "professor"].includes(String(profile.data?.role).toLowerCase())) return response({ error: "Acesso exclusivo de professores." }, 403);
      const result = await admin.from("classes").select("id,name,description,created_by").order("name").range(0, 9999);
      if (result.error) return response({ error: "Não foi possível consultar as turmas." }, 502);
      if ((result.data?.length || 0) >= 10000) return response({ error: "A consulta de turmas precisa ser paginada." }, 422);
      const owners = [...new Set((result.data || []).map(c => c.created_by).filter(Boolean))];
      if (owners.length > 100) return response({ error: "A consulta de responsáveis pelas turmas precisa ser paginada." }, 422);
      const adminIds = new Set<string>();
      for (const owner of owners) {
        const ownerResult = await admin.auth.admin.getUserById(owner);
        if (ownerResult.error) return response({ error: "Não foi possível verificar o responsável pela turma." }, 502);
        if (ownerResult.data.user && canAdmin(ownerResult.data.user)) adminIds.add(owner);
      }
      const classes = (result.data || []).filter(c => adminIds.has(c.created_by));
      if (body.action === "teacher-classes") return response({ classes: classes.map(({ id, name, description }) => ({ id, name, description })) });
      const selectedClass = classes.find(c => c.id === body.class_id);
      if (!selectedClass) return response({ error: "Selecione uma turma cadastrada pelo administrador." }, 400);
      const notebook = body.notebook;
      if (!notebook || typeof notebook !== "object" || Array.isArray(notebook) || !["subject_id", "title", "description"].every(k => typeof notebook[k] === "string" && notebook[k].trim())) return response({ error: "Preencha componente, título e descrição." }, 400);
      const fields = ["subject_id", "subject_name", "title", "deadline", "description", "learning_objective", "competencies", "keywords", "student_instructions", "activity_blocks", "content", "questions_config", "public_questions", "published"];
      const payload = Object.fromEntries(fields.filter(k => Object.hasOwn(notebook, k)).map(k => [k, notebook[k]]));
      payload.class_name = selectedClass.name;
      if (body.notebook_id != null) {
        if (!uuid(body.notebook_id)) return response({ error: "Caderno inválido." }, 400);
        const existing = await caller.from("digital_notebooks").select("created_by").eq("id", body.notebook_id).maybeSingle();
        if (existing.error) return response({ error: "Não foi possível verificar o caderno." }, 502);
        if (!existing.data || (!isAdmin && existing.data.created_by !== identity.user.id)) return response({ error: "Você não pode editar este caderno." }, 403);
        const saved = await caller.from("digital_notebooks").update(payload).eq("id", body.notebook_id).select("id");
        if (saved.error || !saved.data?.length) return response({ error: "Não foi possível salvar o caderno. Confira as permissões docentes." }, 502);
      } else {
        const saved = await caller.from("digital_notebooks").insert({ ...payload, created_by: identity.user.id }).select("id");
        if (saved.error || !saved.data?.length) return response({ error: "Não foi possível salvar o caderno. Confira as permissões docentes." }, 502);
      }
      return response({ ok: true });
    }
    if (!isAdmin) return response({ error: "Esta conta não tem acesso à administração." }, 403);
    if (raw.length > 16384) return response({ error: "Pedido muito grande." }, 413);
    if (body.action === "dashboard") {
      const [profiles, classes, links, notebooks, submissions] = await Promise.all([
        admin.from("profiles").select("id,full_name,role").range(0, 9999),
        admin.from("classes").select("id,name,description").order("name").range(0, 9999),
        caller.rpc("nexusnote_list_students"),
        admin.from("digital_notebooks").select("id", { count: "exact", head: true }),
        admin.from("student_submissions").select("id", { count: "exact", head: true }),
      ]);
      for (const result of [profiles, classes, notebooks, submissions]) if (result.error) return response({ error: message(result.error) }, 502);
      if (links.error) return response({ error: "Não foi possível consultar os vínculos de turma. A conta administrativa precisa de acesso às funções de gestão de alunos existentes.", detail: message(links.error) }, 502);
      if ((profiles.data?.length || 0) >= 10000 || (classes.data?.length || 0) >= 10000) return response({ error: "Há mais registros do que o limite desta consulta. Use uma consulta paginada antes de continuar." }, 422);
      const users = [];
      for (let page = 1; page <= 100; page++) {
        const result = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (result.error) return response({ error: message(result.error) }, 502);
        users.push(...result.data.users);
        if (result.data.users.length < 1000) break;
        if (page === 100) return response({ error: "O limite de contas desta consulta foi atingido." }, 422);
      }
      const profileById = new Map((profiles.data || []).map(p => [p.id, p]));
      const linkById = new Map((Array.isArray(links.data) ? links.data : []).map(p => [p.id, p]));
      const students = users.filter(u => {
        const p = profileById.get(u.id);
        return p?.role === "student" && !canAdmin(u);
      }).map(u => {
        const p = profileById.get(u.id);
        const link = linkById.get(u.id);
        return {
          id: u.id, full_name: p?.full_name || u.user_metadata?.full_name || "Sem nome",
          code: u.email?.endsWith("@nexusnote.local") ? u.email.split("@")[0] : "",
          email: u.email?.endsWith("@nexusnote.local") ? "" : (u.email || ""),
          class_id: link?.class_id || null, class_name: link?.class_name || "",
          created_at: u.created_at, last_sign_in_at: u.last_sign_in_at || null,
        };
      });
      return response({ students, classes: classes.data || [], notebook_count: notebooks.count || 0, submission_count: submissions.count || 0 });
    }
    if (body.action === "create-class") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (!name || name.length > 100 || description.length > 500) return response({ error: "Informe um nome de até 100 caracteres e uma descrição de até 500." }, 400);
      const existing = await admin.from("classes").select("id,name").range(0, 9999);
      if (existing.error) return response({ error: message(existing.error) }, 502);
      if ((existing.data?.length || 0) >= 10000) return response({ error: "Limite de turmas atingido para esta consulta." }, 422);
      if (existing.data?.some(c => c.name.trim().toLowerCase() === name.toLowerCase())) return response({ error: "Já existe uma turma com esse nome." }, 409);
      const result = await admin.from("classes").insert({ name, description: description || null, created_by: identity.user.id }).select("id").single();
      if (result.error) return response({ error: message(result.error) }, 502);
      return response({ ok: true });
    }
    if (body.action === "create-student") {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 120 || !validPassword(body.password)) return response({ error: "Informe o nome e uma senha de 8 a 128 caracteres." }, 400);
      const code = normalizeCode(body.code);
      if (!uuid(body.class_id)) return response({ error: "Selecione uma turma." }, 400);
      const classResult = await admin.from("classes").select("id").eq("id", body.class_id).maybeSingle();
      if (classResult.error) return response({ error: message(classResult.error) }, 502);
      if (!classResult.data) return response({ error: "A turma selecionada não existe." }, 400);
      const result = await admin.auth.admin.createUser({
        email: studentEmail(code), password: body.password, email_confirm: true,
        user_metadata: { full_name: name, role: "student" },
        app_metadata: { nexusnote_managed_student: true },
      });
      if (result.error) {
        const duplicate = /already|registered|exists/i.test(result.error.message);
        return response({ error: duplicate ? "Este código já está cadastrado." : message(result.error) }, duplicate ? 409 : 502);
      }
      const student = result.data.user;
      if (!student) return response({ error: "Não foi possível criar a conta." }, 502);
      const profile = await admin.from("profiles").upsert({ id: student.id, full_name: name, role: "student" }, { onConflict: "id" });
      const assigned = profile.error ? { error: profile.error } : await caller.rpc("nexusnote_assign_student_class", { p_student_id: student.id, p_class_id: body.class_id });
      if (assigned.error) {
        const rollback = await admin.auth.admin.deleteUser(student.id);
        return response({ error: rollback.error ? "A conta foi criada, mas o vínculo de turma falhou. Não repita o cadastro; verifique a conta na administração do serviço." : "O cadastro foi desfeito porque não foi possível salvar o perfil e a turma.", detail: message(assigned.error) }, 502);
      }
      return response({ ok: true });
    }
    if (body.action === "reset-password") {
      if (!uuid(body.student_id) || body.confirm !== true) return response({ error: "Selecione um estudante e confirme a redefinição para a senha padrão." }, 400);
      const [profile, target] = await Promise.all([
        admin.from("profiles").select("id,role").eq("id", body.student_id).maybeSingle(),
        admin.auth.admin.getUserById(body.student_id),
      ]);
      if (profile.error || target.error) return response({ error: "Não foi possível verificar esta conta." }, 502);
      if (!target.data.user || profile.data?.role !== "student" || canAdmin(target.data.user)) return response({ error: "Apenas senhas de estudantes podem ser redefinidas." }, 403);
      const result = await admin.auth.admin.updateUserById(body.student_id, { password: STUDENT_RESET_PASSWORD });
      if (result.error) return response({ error: message(result.error) }, 502);
      return response({ ok: true });
    }
    return response({ error: "Ação inválida." }, 400);
  } catch (error) {
    if (error instanceof SyntaxError) return response({ error: "Pedido inválido." }, 400);
    return response({ error: error instanceof Error ? error.message : "Não foi possível concluir a operação." }, 400);
  }
});
