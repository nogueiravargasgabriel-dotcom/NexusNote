const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
function navigation(hash = '') {
  const context = { state: { user: null }, location: { hash }, isTeacher: () => false,
    document: { getElementById: id => id === 'auth-screen' ? {} : null } };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function defaultScreen()'), source.indexOf('function bindNavigation()')), context);
  return context;
}
test('Visitors start directly on the login screen', () => {
  assert.equal(navigation().defaultScreen(), 'auth-screen');
  assert.match(html, /<section id="auth-screen" class="screen">/);
  assert.doesNotMatch(html, /id="home-screen"/);
});
test('Old home links resolve to the login screen', () => {
  assert.equal(navigation('#home').resolveScreenFromHash(), 'auth-screen');
});
test('Visitors cannot bypass login through a protected screen link', () => {
  assert.equal(navigation('#teacher').resolveScreenFromHash(), 'auth-screen');
});
