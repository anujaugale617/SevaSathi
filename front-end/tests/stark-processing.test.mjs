import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require("typescript");
const managerModule = { exports: {} };
const managerCode = ts.transpileModule(readFileSync(new URL("../src/lib/starkProcessing.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
new Function("exports", managerCode)(managerModule.exports);
const { STARK_MODES, StarkAIProcessingManager } = managerModule.exports;

const readSource = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('all twelve states have status text in every language, and no character artwork', () => {
  const loader = readSource('components/StarkAILoader.tsx');
  const modes = Object.entries(STARK_MODES);
  assert.equal(modes.length, 12);
  for (const [mode, value] of modes) {
    assert.ok(value.label && value.detail);
    assert.equal(loader.match(new RegExp(`^    ${mode}: \\["`, 'gm'))?.length, 2, `${mode} needs Hindi and Marathi`);
  }
  for (const file of ['StarkAILoader', 'ChatWidget', 'StarkInterview'])
    assert.doesNotMatch(readSource(`components/${file}.tsx`), /stark-ai\/|<img|Sticker/);
});

test('the film licence credit stays in the footer with its source and licence', () => {
  const footer = readSource('components/SiteFooter.tsx');
  assert.ok(footer.includes('Film: Oxlaey, edited, CC BY-SA 3.0'));
  assert.ok(footer.includes('https://commons.wikimedia.org/wiki/File:Weed_Invaders_-_Saving_India%27s_Backwaters.webm'));
  assert.ok(footer.includes('https://creativecommons.org/licenses/by-sa/3.0/'));
});

test('each processing stage is explicit; completion requires success and hides', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const manager = new StarkAIProcessingManager();
  const id = manager.begin();
  for (const mode of Object.keys(STARK_MODES).filter(mode => mode !== 'completed')) {
    manager.stage(id, mode);
    assert.equal(manager.getSnapshot().mode, mode);
    assert.equal(manager.getSnapshot().active, true);
  }
  manager.complete(id);
  assert.equal(manager.getSnapshot().mode, 'completed');
  assert.equal(manager.getSnapshot().active, false);
  t.mock.timers.tick(1400);
  assert.equal(manager.getSnapshot().mode, 'idle');
});

test('slow response only reports waiting; it never invents lookup, eligibility or progress', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const manager = new StarkAIProcessingManager();
  const id = manager.begin();
  t.mock.timers.tick(11999);
  assert.equal(manager.getSnapshot().mode, 'waiting');
  t.mock.timers.tick(1);
  assert.equal(manager.getSnapshot().mode, 'extended');
  t.mock.timers.tick(30000);
  assert.equal(manager.getSnapshot().mode, 'extended');
  manager.fail(id);
  assert.equal(manager.getSnapshot().mode, 'idle');
});

test('old events, failures and completion timers cannot overwrite a newer request', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const manager = new StarkAIProcessingManager();
  const old = manager.begin();
  manager.complete(old);
  const current = manager.begin('eligibility');
  manager.event(old, 'response_ready');
  manager.fail(old);
  manager.complete(old);
  t.mock.timers.tick(1400);
  assert.deepEqual(manager.getSnapshot(), { requestId: current, mode: 'eligibility', active: true });
  manager.reset();
  manager.complete(current);
  t.mock.timers.tick(60000);
  assert.equal(manager.getSnapshot().mode, 'idle');
});

test('transport events reflect a received response and cannot regress to waiting', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const manager = new StarkAIProcessingManager();
  const id = manager.begin();
  manager.event(id, 'response_received');
  t.mock.timers.tick(12000);
  assert.equal(manager.getSnapshot().mode, 'almost');
  manager.event(id, 'response_ready');
  assert.equal(manager.getSnapshot().mode, 'generating');
  manager.fail(id);
  assert.equal(manager.getSnapshot().mode, 'idle');
});

// Test the actual API module with only its storage/localization dependencies stubbed.
// No live credentials or network calls; Node's built-in runner needs no new dependency.
const source = readFileSync(new URL('../src/lib/api.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const module = { exports: {} };
new Function('require', 'module', 'exports', code)((name) => {
  if (name === './profiles') return { profileToken: () => null };
  if (name === './i18n') return { DICTIONARIES: { en: { errors: { timeout: 'Timed out', server: 'Server error', unreachable: 'Offline' } } } };
  throw new Error(`Unexpected dependency ${name}`);
}, module, module.exports);
const { sendChat } = module.exports;
const payload = { message: 'student schemes', history: [], preferred_language: 'en' };
const reply = { answer: 'Here are the schemes.', status: 'catalog_only', sources: [], interview: null };

test('API emits transport stages only after success, preserving conversation payload', async (t) => {
  const events = [];
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), payload);
    return new Response(JSON.stringify({ ok: true, data: reply }));
  });
  assert.deepEqual(await sendChat(payload, new AbortController().signal, event => events.push(event)), reply);
  assert.deepEqual(events, ['response_received', 'response_ready']);
});

test('API failure and retry do not emit false completion', async (t) => {
  let count = 0;
  const events = [];
  t.mock.method(globalThis, 'fetch', async () => ++count === 1
    ? new Response(JSON.stringify({ error: { code: 'server_error' } }), { status: 503 })
    : new Response(JSON.stringify({ ok: true, data: reply })));
  await assert.rejects(sendChat(payload, new AbortController().signal, e => events.push(e)), { code: 'server_error' });
  assert.deepEqual(events, []);
  assert.equal((await sendChat(payload, new AbortController().signal)).answer, reply.answer);
});

test('API timeout terminates at 45 seconds; explicit cancellation remains distinct', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(globalThis, 'fetch', (_, { signal }) => new Promise((resolve, reject) => {
    const cancel = () => reject(new DOMException('Aborted', 'AbortError'));
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
  }));
  const timeout = assert.rejects(sendChat(payload, new AbortController().signal), { code: 'timeout' });
  t.mock.timers.tick(45000);
  await timeout;
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(sendChat(payload, controller.signal), { code: 'cancelled' });
});

test('malformed or empty successful replies are errors, not completed responses', async (t) => {
  for (const data of [null, { ...reply, answer: '' }, { ...reply, sources: null }]) {
    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ ok: true, data })));
    await assert.rejects(sendChat(payload, new AbortController().signal), { code: 'server_error' });
  }
});
