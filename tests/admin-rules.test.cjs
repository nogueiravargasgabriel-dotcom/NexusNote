const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const rulesContext = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../admin-rules.js'), 'utf8'), rulesContext);
const rules = rulesContext.NexusAdminRules;

test('only the confirmed laboratoriocosmicoedu account can administer', () => {
  assert.equal(rules.canAdmin({ email: 'laboratoriocosmicoedu@gmail.com', email_confirmed_at: '2026-12-14' }), true);
  assert.equal(rules.canAdmin({ email: 'student@example.org', email_confirmed_at: '2026-12-14', user_metadata: { role: 'admin' } }), false);
  assert.equal(rules.canAdmin({ email: 'laboratoriocosmicoedu@gmail.com' }), false);
});
test('the former administrator no longer has admin access', () => {
  assert.equal(rules.canAdmin({ email: 'labcosedu@gmail.com', email_confirmed_at: '2026-12-14' }), false);
});
test('student codes use the same normalized credential for signup and login', () => {
  assert.equal(rules.codeEmail(' ALUNO001 '), 'aluno001@nexusnote.local');
  assert.equal(rules.codeEmail('aluno001'), 'aluno001@nexusnote.local');
  assert.throws(() => rules.codeEmail('nome com espaço'));
  assert.throws(() => rules.codeEmail('ab'));
  assert.throws(() => rules.codeEmail('aluno@externo.com'));
});
test('new student passwords must have at least eight characters', () => {
  assert.equal(rules.validPassword('abcdefg'), false);
  assert.equal(rules.validPassword('abcdefgh'), true);
  assert.equal(rules.validPassword('x'.repeat(129)), false);
});
test('admin hashes do not give students or guests admin access', () => {
  const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
  const context = vm.createContext({
    window: { NexusAdminRules: rules }, location: { hash: '#admin' },
    document: { addEventListener() {}, getElementById(id) { return ['admin-screen','auth-screen','student-screen','teacher-screen'].includes(id) ? {} : null; } },
  });
  vm.runInContext(source, context);
  assert.equal(vm.runInContext('resolveScreenFromHash()', context), 'auth-screen');
  vm.runInContext('state.user = { email:"student@example.org", email_confirmed_at:"2026-12-14" }; state.profile = { role:"student" }', context);
  assert.equal(vm.runInContext('resolveScreenFromHash()', context), 'student-screen');
  vm.runInContext('state.user = { email:"laboratoriocosmicoedu@gmail.com", email_confirmed_at:"2026-12-14" }', context);
  assert.equal(vm.runInContext('resolveScreenFromHash()', context), 'admin-screen');
});
test('access remains login-only even if a removed registration mode is requested', async () => {
  let logins = 0;
  let signups = 0;
  const fields = { '#auth-email': { value: 'ALUNO001' }, '#auth-password': { value: 'test-password' }, '#auth-submit': {}, '#remember-session': { checked: true } };
  const context = vm.createContext({
    window: { NexusAdminRules: rules, supabaseClient: { auth: {
      signUp: async () => { signups++; return {}; },
      signInWithPassword: async body => { assert.equal(body.email, 'aluno001@nexusnote.local'); logins++; return { data: { session: null } }; },
    } } },
    document: { addEventListener() {}, querySelector: selector => fields[selector] || null },
    localStorage: { setItem() {} }, console,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8'), context);
  vm.runInContext('state.authMode = "register"', context);
  await vm.runInContext('authenticate({ preventDefault() {} })', context);
  assert.equal(logins, 1);
  assert.equal(signups, 0);
});
