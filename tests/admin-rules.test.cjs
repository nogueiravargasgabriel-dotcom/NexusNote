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
