// dsh-literature-agents — browser-half smoke test.
//
// `client.js` is a __ModuleLoader__ bundle, so it can only be checked by giving it
// the three globals a Web client provides: `window.__ModuleLoader__`, `React` and
// `fetch`. This harness supplies a miniature React (useState/useEffect with a
// real re-render loop), records every request the button makes, and asserts the
// rendered switch — including what it sends when the Host answers or fails.
//
//   node dev/client-smoke.mjs

import assert from 'node:assert/strict';

const SLOT = 'conversation.input.left';
const ENTRY_ID = 'literature-toggle';
const ENTRY_PANEL = 'literature-panel-entry';
const ROUTE = '/plugins/dsh-literature-agents';

let failures = 0;
async function check(label, body) {
  try {
    await body();
    console.log('ok   ' + label);
  } catch (error) {
    failures += 1;
    const message = String((error && error.message) || error).split('\n').join('\n     ');
    console.log('FAIL ' + label + '\n     ' + message);
  }
}

/* ---- the three globals a Web client provides ---------------------------- */

let loaded;
globalThis.window = {
  __ModuleLoader__: {
    load(module) {
      loaded = module;
    },
  },
};

const requests = [];
let responder = () => ({ ok: true, json: () => ({ sessionId: 'session-1', enabled: true }) });
globalThis.fetch = (url, options) => {
  requests.push({ url, options: options ?? {} });
  return Promise.resolve(responder(url, options));
};

const json = (body) => () => ({ ok: true, json: () => body });
// A real fetch fails asynchronously; a synchronous throw would not reach the
// component's .catch().
const offline = () => Promise.reject(new Error('network down'));

/* ---- a miniature React with a real render loop -------------------------- */

function createHarness() {
  const harness = {
    states: [],
    deps: [],
    cursor: 0,
    queued: [],
    dirty: false,
    tree: null,
    renders: 0,
    Component: null,
    props: null,
  };

  harness.react = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children: children.flat() };
    },
    useState(initial) {
      const index = harness.cursor;
      harness.cursor += 1;
      if (index >= harness.states.length) {
        harness.states.push(typeof initial === 'function' ? initial() : initial);
      }
      return [
        harness.states[index],
        (value) => {
          harness.states[index] =
            typeof value === 'function' ? value(harness.states[index]) : value;
          harness.dirty = true;
        },
      ];
    },
    useEffect(effect, deps) {
      const index = harness.cursor;
      harness.cursor += 1;
      const previous = harness.deps[index];
      const changed =
        previous === undefined ||
        !Array.isArray(previous) ||
        !Array.isArray(deps) ||
        deps.some((value, position) => value !== previous[position]);
      harness.deps[index] = deps;
      if (changed) harness.queued.push(effect);
    },
  };

  harness.draw = () => {
    harness.cursor = 0;
    harness.renders += 1;
    harness.tree = harness.renderNode(harness.Component(harness.props));
    return harness.tree;
  };

  // Real React invokes nested function components during render; this walk
  // does the same so components like the panel (a child of the gear entry)
  // materialise. Hook positions stay stable because the tree shape is stable.
  harness.renderNode = (node) => {
    if (Array.isArray(node)) return node.map(harness.renderNode);
    if (node === null || typeof node !== 'object') return node;
    if (typeof node.type === 'function') return harness.renderNode(node.type(node.props ?? {}));
    return {
      type: node.type,
      props: node.props,
      children: (node.children ?? []).map(harness.renderNode),
    };
  };

  harness.mount = (Component, props) => {
    harness.Component = Component;
    harness.props = props;
    return harness.draw();
  };

  harness.settle = async () => {
    for (let round = 0; round < 20; round += 1) {
      for (const effect of harness.queued.splice(0)) effect();
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!harness.dirty) return harness.tree;
      harness.dirty = false;
      harness.draw();
    }
    throw new Error('the render loop never settled');
  };

  return harness;
}

function nodes(tree, predicate, found = []) {
  if (Array.isArray(tree)) {
    for (const child of tree) nodes(child, predicate, found);
    return found;
  }
  if (tree === null || typeof tree !== 'object') return found;
  if (predicate(tree)) found.push(tree);
  for (const child of tree.children ?? []) nodes(child, predicate, found);
  return found;
}

const one = (tree, predicate) => {
  const hits = nodes(tree, predicate);
  assert.equal(hits.length, 1, 'expected exactly one node, saw ' + hits.length);
  return hits[0];
};

const buttonOf = (tree) => one(tree, (node) => node.type === 'button');
const textsOf = (tree, found = []) => {
  if (Array.isArray(tree)) {
    for (const child of tree) textsOf(child, found);
    return found;
  }
  if (typeof tree === 'string' || typeof tree === 'number') {
    found.push(String(tree));
    return found;
  }
  if (tree === null || typeof tree !== 'object') return found;
  for (const child of tree.children ?? []) textsOf(child, found);
  return found;
};

console.log('dsh-literature-agents client smoke test');

/* ---- 1. Bundle contract ------------------------------------------------- */

await import('../client.js');

await check('the bundle registers under the package name', () => {
  assert.ok(loaded, 'window.__ModuleLoader__.load was never called');
  assert.equal(loaded.id, 'dsh-literature-agents');
  assert.equal(typeof loaded.factory, 'function');
});

const harness = createHarness();
const module = loaded.factory((id) => {
  assert.equal(id, 'react', 'the bundle must only require react');
  return harness.react;
});

await check('the factory contributes one slot and no more', () => {
  assert.deepEqual(module.inject, ['slots']);
  assert.equal(typeof module.apply, 'function');
});

let injectedSlot;
const registered = [];
const components = [];
const slots = {
  inject(name, callback) {
    injectedSlot = name;
    const dispose = callback();
    assert.equal(typeof dispose, 'function', 'the inject callback must return a disposer');
  },
  register(entry, component) {
    registered.push(entry);
    components.push(component);
    return () => {};
  },
};

await check('apply registers both composer entries', () => {
  module.apply({ slots });
  assert.equal(injectedSlot, SLOT);
  assert.deepEqual(registered, [
    { name: SLOT, id: ENTRY_ID, order: 20 },
    { name: SLOT, id: ENTRY_PANEL, order: 21 },
  ]);
  assert.equal(typeof components[0], 'function');
  assert.equal(typeof components[1], 'function');
});

const Component = components[0];
const GearEntry = components[1];

/* ---- 2. First paint and Host read -------------------------------------- */

responder = json({ sessionId: 'session-1', enabled: true });
harness.mount(Component, { sessionId: 'session-1' });
const first = harness.tree;

await check('the first paint is a muted reading state', () => {
  const button = buttonOf(first);
  assert.equal(button.props.role, 'switch');
  assert.equal(button.props['aria-checked'], false);
  assert.equal(button.props['data-on'], '0');
  assert.equal(button.props.disabled, false);
  assert.equal(button.props.title, '正在读取古籍插件状态…');
  assert.ok(textsOf(first).includes('古籍'));
});

await check('the button reads its state from the Host route', async () => {
  await harness.settle();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, ROUTE + '/state?session=session-1');
  assert.equal(requests[0].options.cache, 'no-store');
  assert.equal(requests[0].options.method, undefined, 'reading state must not write');
  const button = buttonOf(harness.tree);
  assert.equal(button.props['aria-checked'], true);
  assert.equal(button.props['data-on'], '1');
  assert.equal(button.props.title, '古籍插件已开启（本对话）：点击关闭，下一轮生效');
});

/* ---- 3. Flipping from the UI ------------------------------------------- */

await check('a click posts the toggle and follows the answer', async () => {
  responder = json({ sessionId: 'session-1', enabled: false });
  buttonOf(harness.tree).props.onClick();
  await harness.settle();
  const post = requests.filter((entry) => entry.options.method === 'POST').pop();
  assert.ok(post, 'no POST was sent');
  assert.equal(post.url, ROUTE + '/toggle');
  assert.equal(post.options.method, 'POST');
  assert.equal(post.options.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(post.options.body), { sessionId: 'session-1' });
  const button = buttonOf(harness.tree);
  assert.equal(button.props['data-on'], '0');
  assert.equal(button.props['aria-checked'], false);
  assert.equal(button.props.title, '古籍插件已关闭（本对话）：点击开启');
  assert.equal(button.props.disabled, false, 'the button must leave its busy state');
});

/* ---- 4. Host failures --------------------------------------------------- */

await check('a failed read shows the retry hint and retries with GET', async () => {
  const failing = createHarness();
  const module2 = loaded.factory(() => failing.react);
  const retryComponents = [];
  module2.apply({
    slots: {
      inject: (name, callback) => callback(),
      register: (entry, component) => {
        retryComponents.push(component);
      },
    },
  });
  const retryComponent = retryComponents[0];
  responder = offline;
  const before = requests.length;
  failing.mount(retryComponent, { sessionId: 'session-2' });
  await failing.settle();
  const button = buttonOf(failing.tree);
  assert.equal(button.props['data-failed'], '1');
  assert.equal(button.props.title, '古籍插件状态读取失败：点击重试');
  assert.equal(requests.length, before + 1);
  button.props.onClick();
  await failing.settle();
  assert.equal(requests.length, before + 2);
  assert.equal(requests[before + 1].url, ROUTE + '/state?session=session-2');
  assert.equal(requests[before + 1].options.method, undefined, 'a retry must not toggle');
});

await check('no session id keeps the button inert and silent', async () => {
  const idle = createHarness();
  const module3 = loaded.factory(() => idle.react);
  const idleComponents = [];
  module3.apply({
    slots: {
      inject: (name, callback) => callback(),
      register: (entry, component) => {
        idleComponents.push(component);
      },
    },
  });
  const idleComponent = idleComponents[0];
  const before = requests.length;
  idle.mount(idleComponent, {});
  await idle.settle();
  const button = buttonOf(idle.tree);
  assert.equal(requests.length, before);
  button.props.onClick();
  await idle.settle();
  assert.equal(requests.length, before);
});

/* ---- 5. Presentation ---------------------------------------------------- */

await check('styles, glyph and label are inline, theme-token based', () => {
  const style = one(harness.tree, (node) => node.type === 'style');
  const css = textsOf(style).join('');
  assert.ok(css.includes('.dslt-btn'), 'no button class');
  assert.ok(css.includes('var(--dsw-alias-brand-primary)'), 'no brand token');
  assert.ok(css.includes('var(--dsw-alias-border-l1)'), 'no border token');
  const svg = one(harness.tree, (node) => node.type === 'svg');
  assert.equal(svg.props['aria-hidden'], 'true');
  assert.equal(nodes(svg, (node) => node.type === 'path').length, 3);
  assert.ok(textsOf(harness.tree).includes('古籍'));
});

/* ---- 6. The data-source panel ------------------------------------------- */

const sourcesBody = {
  ncpssd: true,
  webClues: true,
  classicLinks: true,
  cbdbLocal: true,
  cbdbDbPath: '',
  ncpssdCookie: { configured: false },
};

/**
 * Each panel test needs its own bundle instance: the factory closes over the
 * `React` it is given, so a component mounted on harness X must come from a
 * factory bound to X's react, or its state updates land elsewhere.
 */
function bootGear(harness) {
  const gearComponents = [];
  loaded.factory(() => harness.react).apply({
    slots: {
      inject: (name, callback) => callback(),
      register: (entry, component) => {
        gearComponents.push(component);
        return () => {};
      },
    },
  });
  const gear = gearComponents[1];
  assert.equal(typeof gear, 'function', 'the gear entry is missing');
  return gear;
}

await check('the gear opens a panel that reads GET /sources', async () => {
  responder = json(sourcesBody);
  const panel = createHarness();
  panel.mount(bootGear(panel), {});
  await panel.settle();
  const gear = one(
    panel.tree,
    (node) => node.type === 'button' && node.props['aria-label'] === '数据源设置',
  );
  assert.equal(gear.props['data-on'], '0');
  assert.equal(nodes(panel.tree, (node) => node.props?.role === 'dialog').length, 0, 'closed at first');
  gear.props.onClick();
  await panel.settle();
  assert.equal(nodes(panel.tree, (node) => node.props?.role === 'dialog').length, 1, 'open after click');
  const get = requests
    .filter((entry) => entry.options.method === undefined && String(entry.url).endsWith('/sources'))
    .pop();
  assert.ok(get, 'no GET /sources was sent');
  const checkboxes = nodes(panel.tree, (node) => node.type === 'input' && node.props.type === 'checkbox');
  assert.equal(checkboxes.length, 4, 'four source switches');
  assert.ok(
    nodes(panel.tree, (node) => node.type === 'input' && node.props.type === 'text').length >= 1,
    'CBDB path field',
  );
  assert.ok(nodes(panel.tree, (node) => node.type === 'textarea').length === 1, 'cookie field');
  // Closed panel mounts no dialog back.
  one(panel.tree, (node) => node.type === 'button' && node.props['aria-label'] === '关闭').props.onClick();
  await panel.settle();
  assert.equal(nodes(panel.tree, (node) => node.props?.role === 'dialog').length, 0);
});

await check('saving posts the switches and path, without an untouched cookie', async () => {
  responder = json(sourcesBody);
  const panel = createHarness();
  panel.mount(bootGear(panel), {});
  await panel.settle();
  one(panel.tree, (node) => node.type === 'button' && node.props['aria-label'] === '数据源设置').props.onClick();
  await panel.settle();
  // Flip one switch and type a CBDB path, settling so the click below sees the
  // fresh render (real React re-renders between events too).
  const checkboxes = nodes(panel.tree, (node) => node.type === 'input' && node.props.type === 'checkbox');
  checkboxes[0].props.onChange({ target: { checked: false } });
  const pathField = one(panel.tree, (node) => node.type === 'input' && node.props.type === 'text');
  pathField.props.onChange({ target: { value: '/tmp/cbdb.db' } });
  await panel.settle();
  const before = requests.length;
  const save = one(
    panel.tree,
    (node) => node.type === 'button' && textsOf(node).includes('保存'),
  );
  save.props.onClick();
  await panel.settle();
  const post = requests
    .slice(before)
    .find((entry) => entry.options.method === 'POST' && String(entry.url).endsWith('/sources'));
  assert.ok(post, 'no POST /sources was sent');
  const body = JSON.parse(post.options.body);
  assert.equal(body.ncpssd, false);
  assert.equal(body.webClues, true);
  assert.equal(body.classicLinks, true);
  assert.equal(body.cbdbLocal, true);
  assert.equal(body.cbdbDbPath, '/tmp/cbdb.db');
  assert.equal('ncpssdCookie' in body, false, 'an untouched cookie must not be rewritten');
  assert.ok(textsOf(panel.tree).some((text) => text.includes('已保存')), 'no saved status shown');
});

await check('the cookie is write-only: paste posts it, clear empties it', async () => {
  responder = json(Object.assign({}, sourcesBody, { ncpssdCookie: { configured: true } }));
  const panel = createHarness();
  panel.mount(bootGear(panel), {});
  await panel.settle();
  one(panel.tree, (node) => node.type === 'button' && node.props['aria-label'] === '数据源设置').props.onClick();
  await panel.settle();
  const textarea = one(panel.tree, (node) => node.type === 'textarea');
  textarea.props.onChange({ target: { value: 'CP-Flake=x' } });
  await panel.settle();
  const before = requests.length;
  one(panel.tree, (node) => node.type === 'button' && textsOf(node).includes('保存')).props.onClick();
  await panel.settle();
  const post = requests
    .slice(before)
    .find((entry) => entry.options.method === 'POST' && String(entry.url).endsWith('/sources'));
  assert.ok(post, 'no POST /sources was sent');
  assert.equal(JSON.parse(post.options.body).ncpssdCookie, 'CP-Flake=x');
  assert.ok(textsOf(panel.tree).some((text) => text.includes('不回显')), 'masked hint missing');
  // Clearing sends an empty string and the field resets.
  const clear = one(
    panel.tree,
    (node) => node.type === 'button' && textsOf(node).includes('清除 cookie'),
  );
  const beforeClear = requests.length;
  clear.props.onClick();
  await panel.settle();
  const cleared = requests
    .slice(beforeClear)
    .find((entry) => entry.options.method === 'POST' && String(entry.url).endsWith('/sources'));
  assert.ok(cleared, 'no clear POST');
  assert.equal(JSON.parse(cleared.options.body).ncpssdCookie, '');
  assert.equal(
    one(panel.tree, (node) => node.type === 'textarea').props.value,
    '',
    'the cookie field must reset',
  );
});

console.log('');
if (failures === 0) {
  console.log('client smoke: all checks passed');
  process.exit(0);
}
console.log('client smoke: ' + failures + ' check(s) failed');
process.exit(1);
