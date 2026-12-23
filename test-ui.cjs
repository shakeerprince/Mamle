// Run with node --test test-ui.cjs. No emulator or network required.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, storage) {
  const source = readFileSync(path.join(__dirname, file), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const exports = {};
  const resolve = name => name === './mmkvStorage' ? { mmkvStorage: storage } : require(name);
  new Function('exports', 'require', outputText)(exports, resolve);
  return exports;
}

const { measureLayout } = load('src/components/common/layout.ts');

test('poster columns and gaps fit between both safe edges across window and text sizes', () => {
  for (const width of [240, 280, 320, 360, 390, 412, 600, 680, 768, 820, 1024, 1280, 1920]) {
    for (const font of [0.85, 1, 1.3, 1.8, 2]) {
      for (const inset of [0, 16, 36]) {
        const { columns, gap, card, content, edge, hero } = measureLayout(width, 820, font, inset);
        const occupied = columns * card + gap * (columns - 1);
        assert.ok(columns >= 1 && card > 0 && hero > 0);
        assert.ok(edge >= inset && content === width - 2 * edge);
        assert.ok(occupied <= content && content - occupied < columns);
      }
    }
  }
});

test('small phones, regular phones and tablets adapt without oversizing posters', () => {
  const size = (width, font = 1) => measureLayout(width, 800, font);
  assert.equal(size(320).columns, 2);
  assert.equal(size(360).columns, 3);
  assert.ok(size(768).columns >= 5);
  assert.ok(size(1280).card <= 160);
  assert.ok(size(360, 1.6).columns < size(360).columns);
});

test('turning off the selected provider clears the filter and persists the disabled state', () => {
  const db = new Map();
  const storage = {
    getItem: key => db.get(key) ?? null,
    setItem: (key, value) => db.set(key, value),
    removeItem: key => db.delete(key),
  };
  const startup = () => load('src/store/useProviderStore.ts', storage).useProviderStore;
  const store = startup();
  const actions = store.getState();
  actions.installProvider('repo', { value: 'a', name: 'A' });
  actions.installProvider('repo', { value: 'b', name: 'B' });
  actions.setActiveProvider('repo/a');
  actions.toggleProvider('repo/b');
  assert.equal(store.getState().activeProviderId, 'repo/a');
  actions.toggleProvider('repo/a');
  assert.equal(store.getState().activeProviderId, null);
  assert.equal(actions.getEnabledProviders().length, 0);
  const restored = startup().getState();
  assert.equal(restored.activeProviderId, null);
  assert.equal(restored.getEnabledProviders().length, 0);
  restored.toggleProvider('repo/a');
  assert.deepEqual(restored.getEnabledProviders().map(p => p.id), ['repo/a']);
});
