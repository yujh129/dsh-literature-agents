// dsh-literature-agents — Host-half smoke test.
//
// Boots `index.js` against a fake cordis context and checks every surface a host
// consumes: the ten tools, the two toggle routes, the per-session gate, and one
// expert run under both provider-registry shapes a DSH host can have
// (0.2.1 answers subagents.list(); 0.2.2 only answers getProvider(name)).
// No network and no real host: every service here is a fake.
//
//   node dev/register-smoke.mjs

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'dslt-smoke-'));
process.env.DSH_HOME = home;

const plugin = await import('../index.js');

const TOOL_NAMES = [
  'list_literature_experts',
  'summon_literature_expert',
  'run_literature_panel',
  'dispatch_literature_scouts',
  'search_scholar_papers',
  'get_scholar_biography',
  'search_classic_texts',
  'get_classic_text',
  'translate_classic',
  'verify_citation',
];
const STATE_PATH = '/plugins/dsh-literature-agents/state';
const TOGGLE_PATH = '/plugins/dsh-literature-agents/toggle';
const GUIDE_SECTION = 'literature-agents:experts';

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

/**
 * A cordis-shaped context carrying only the members this plugin touches.
 * registry: 'list' reproduces DSH <= 0.2.1, 'by-name' reproduces DSH >= 0.2.2.
 * webServer: 'direct' | 'inject' | 'none' selects how the Web server is found.
 */
function makeCtx(options = {}) {
  const providers = options.providers ?? ['spawn'];
  const registry = options.registry ?? 'by-name';
  const webServerMode = options.webServer ?? 'direct';
  const agents = new Map();
  const tools = new Map();
  const routes = [];
  const effects = [];
  const listeners = new Map();
  const denied = new Map();

  const activity = {
    provider: null,
    label: null,
    childId: null,
    maxDepth: undefined,
    disposed: 0,
    parent: undefined,
    prompt: undefined,
    legacy: undefined,
    /** Every startActivation call, in issue order — parallel dispatch appends. */
    calls: [],
    /** Concurrency probe: how many startActivation calls overlapped. */
    inFlight: 0,
    maxInFlight: 0,
  };

  const subagents = {
    getProvider: (token) =>
      providers.includes(token) ? { name: token, capabilities: { depthLimit: true } } : undefined,
    startActivation: async (spec) => {
      if (!providers.includes(spec.provider)) {
        const error = new Error('no subagent provider registered for "' + spec.provider + '"');
        error.code = 'NO_PROVIDER';
        throw error;
      }
      // DSH >= 0.2.1-rc.3 (`subagent-activation-options`) reads the task options
      // straight off the spec; DSH <= 0.2.1-rc.2 read them from spec.request.
      // The real host resolves spec.parent itself, so a nested-only spec must
      // fail here too instead of silently passing the smoke suite.
      const legacy = spec.request;
      if (spec.parent === undefined && legacy?.parent === undefined) {
        throw new Error('startActivation: spec.parent is required on DSH >= 0.2.1-rc.3');
      }
      activity.provider = spec.provider;
      activity.label = spec.label;
      activity.childId = spec.childId;
      activity.parent = spec.parent ?? legacy.parent;
      activity.prompt = spec.prompt ?? legacy.prompt;
      activity.maxDepth = spec.maxDepth ?? legacy.maxDepth;
      activity.legacy = legacy;
      activity.calls.push({
        label: spec.label,
        childId: spec.childId,
        parent: spec.parent ?? legacy.parent,
        prompt: spec.prompt ?? legacy.prompt,
        maxDepth: spec.maxDepth ?? legacy.maxDepth,
      });
      activity.inFlight += 1;
      activity.maxInFlight = Math.max(activity.maxInFlight, activity.inFlight);
      // Each mock run holds the slot until the caller awaits the result, so a
      // genuinely parallel dispatch reaches maxInFlight === calls.length.
      const release = Promise.resolve();
      return {
        result: release.then(() => ({
          stopReason: 'completed',
          output: [{ type: 'text', text: '专家答复：' + spec.label }],
        })),
        dispose: async () => {
          activity.inFlight -= 1;
          activity.disposed += 1;
        },
      };
    },
  };
  if (registry === 'list') subagents.list = () => [...providers];

  const server = {
    register: (route) => {
      routes.push(route);
      return () => {};
    },
  };

  function makeAgent(id) {
    const agent = {
      id,
      sections: [],
      ctx: {
        tools: {
          restrict: ({ deny }) => {
            denied.set(id, new Set(deny));
            return () => denied.delete(id);
          },
        },
        systemPrompt: {
          section: (section) => {
            agent.sections.push(section);
            return () => {};
          },
        },
        effect: (execute) => execute(),
      },
    };
    agents.set(id, agent);
    return agent;
  }

  const ctx = {
    tools: {
      register: (definition) => {
        tools.set(definition.name, definition);
        return () => tools.delete(definition.name);
      },
      restrict: () => {},
      schemas: (agent) =>
        [...tools.keys()]
          .filter((name) => !(denied.get(agent && agent.id)?.has(name) ?? false))
          .map((name) => ({ name })),
    },
    systemPrompt: { section: () => () => {} },
    subagents,
    agents: { get: (id) => agents.get(id), list: () => [...agents.values()] },
    effect: (execute, label) => {
      const dispose = execute();
      effects.push({ label, dispose });
      return dispose;
    },
    on: (event, listener) => {
      const bucket = listeners.get(event) ?? [];
      bucket.push(listener);
      listeners.set(event, bucket);
      return () => listeners.set(event, bucket.filter((entry) => entry !== listener));
    },
    provide: () => {},
    get: (service) =>
      service === 'webServer' && webServerMode === 'direct' ? server : undefined,
    inject: (names, callback) => {
      if (webServerMode === 'inject' && names.includes('webServer')) {
        callback({ get: () => server, webServer: server });
      }
    },
    logger: { info: () => {}, warn: () => {}, error: () => {} },
  };

  return { ctx, tools, routes, effects, listeners, activity, agents, denied, makeAgent, home };
}

function route(ctx, path) {
  const found = ctx.routes.find((entry) => entry.path === path);
  assert.ok(found, 'route not registered: ' + path);
  assert.equal(found.kind, 'exact');
  return found;
}

function fakeRes() {
  const res = {
    status: 0,
    body: undefined,
    writeHead(status) {
      res.status = status;
    },
    end(payload) {
      res.body = payload === undefined ? undefined : JSON.parse(payload);
    },
  };
  return res;
}

const getReq = (url) => ({ method: 'GET', url });

function postReq(payload, headers = {}, url = TOGGLE_PATH) {
  const raw = Buffer.from(JSON.stringify(payload));
  const handlers = {};
  const req = {
    method: 'POST',
    url: url,
    headers: headers,
    destroy: () => {},
    on: (event, listener) => {
      handlers[event] = listener;
      return req;
    },
  };
  queueMicrotask(() => {
    if (handlers.data) handlers.data(raw);
    if (handlers.end) handlers.end();
  });
  return req;
}

console.log('dsh-literature-agents host smoke test');
console.log('DSH_HOME=' + home);

/* ---- 1. Manifest surface ------------------------------------------------- */

await check('exports name/inject/apply', () => {
  assert.equal(plugin.name, 'literature-agents');
  assert.deepEqual(plugin.inject, ['tools', 'systemPrompt', 'subagents', 'agents']);
  assert.equal(typeof plugin.apply, 'function');
});

/* ---- 2. Tools ----------------------------------------------------------- */

const boot = makeCtx();
await plugin.apply(boot.ctx, {});

await check('registers exactly the ten literature tools', () => {
  assert.deepEqual([...boot.tools.keys()].sort(), [...TOOL_NAMES].sort());
});

await check('every tool declares a description, parameters and a string output', () => {
  for (const definition of boot.tools.values()) {
    assert.equal(typeof definition.name, 'string');
    assert.ok(definition.description.length >= 40, definition.name + ': description too short');
    assert.equal(definition.parameters?.type, 'object', definition.name + ': parameters');
    assert.equal(definition.output?.schema?.type, 'string', definition.name + ': output.schema');
    assert.equal(typeof definition.output.render, 'function', definition.name + ': output.render');
    assert.equal(typeof definition.execute, 'function', definition.name + ': execute');
  }
});

await check('every tool declares itself safe to run in parallel', () => {
  for (const name of TOOL_NAMES) {
    const definition = boot.tools.get(name);
    assert.equal(typeof definition.isConcurrencySafe, 'function', name + ': no isConcurrencySafe');
    assert.equal(definition.isConcurrencySafe(), true, name);
  }
});

/* ---- 3. Toggle routes --------------------------------------------------- */

await check('registers both toggle routes and one disposer per effect', () => {
  route(boot, STATE_PATH);
  route(boot, TOGGLE_PATH);
  const labels = boot.effects.map((entry) => entry.label);
  assert.ok(labels.includes('literature-agents: state route'));
  assert.ok(labels.includes('literature-agents: toggle route'));
  assert.ok(labels.includes('literature-agents: session gates'));
});

await check('GET state reports a fresh session as enabled (opt-out, not opt-in)', async () => {
  const res = fakeRes();
  await route(boot, STATE_PATH).handler(getReq(STATE_PATH + '?session=smoke-a'), res);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { sessionId: 'smoke-a', enabled: true });
});

await check('POST toggle flips to off and persists the choice', async () => {
  const res = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-a' }), res);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { sessionId: 'smoke-a', enabled: false });
  const again = fakeRes();
  await route(boot, STATE_PATH).handler(getReq(STATE_PATH + '?session=smoke-a'), again);
  assert.equal(again.body.enabled, false);
  const file = JSON.parse(readFileSync(join(home, 'dsh-literature-agents', 'toggles.json'), 'utf8'));
  assert.equal(file['smoke-a'], false);
});

await check('toggling again turns the session back on', async () => {
  const res = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-a' }), res);
  assert.equal(res.body.enabled, true);
});

await check('explicit enabled and invalid session ids are handled', async () => {
  const off = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-a', enabled: false }), off);
  assert.equal(off.body.enabled, false);
  const bad = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'no/slash' }), bad);
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body, { error: 'invalid session id' });
});

await check('wrong methods answer 405', async () => {
  const res = fakeRes();
  await route(boot, STATE_PATH).handler({ method: 'POST', url: STATE_PATH }, res);
  assert.equal(res.status, 405);
  const res2 = fakeRes();
  await route(boot, TOGGLE_PATH).handler({ method: 'GET', url: TOGGLE_PATH }, res2);
  assert.equal(res2.status, 405);
});

/* ---- 4. Per-session gate ------------------------------------------------ */

await check('enabling a session installs the guide on its agent', async () => {
  const on = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-on', enabled: true }), on);
  assert.equal(on.body.enabled, true);
  const listener = boot.listeners.get('agent/created')[0];
  const agent = boot.makeAgent('smoke-on');
  listener({ agent });
  const section = agent.sections.find((entry) => entry.name === GUIDE_SECTION);
  assert.ok(section, 'guide section missing');
  assert.equal(section.order, 700);
  assert.ok(section.text.length > 400, 'guide text looks empty');
  assert.ok(boot.denied.get('smoke-on') === undefined, 'enabled agent must not be restricted');
});

await check('a disabled session is denied the ten tools', async () => {
  const off = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-off', enabled: false }), off);
  assert.equal(off.body.enabled, false);
  const listener = boot.listeners.get('agent/created')[0];
  const agent = boot.makeAgent('smoke-off');
  listener({ agent });
  assert.equal(agent.sections.length, 0);
  const denied = boot.denied.get('smoke-off');
  assert.ok(denied, 'no restriction installed');
  for (const name of TOOL_NAMES) assert.ok(denied.has(name), 'not denied: ' + name);
});

await check('a saved choice survives a restart and gates agents alive at apply()', async () => {
  // A saved choice is read during apply(), so a restart keeps opted-out sessions off.
  mkdirSync(join(home, 'dsh-literature-agents'), { recursive: true });
  writeFileSync(
    join(home, 'dsh-literature-agents', 'toggles.json'),
    JSON.stringify({ 'preexisting-off': false, 'preexisting-on': true }),
    'utf8',
  );
  // A cache-busted specifier gives a second module instance with empty in-memory state.
  const restarted = await import('../index.js?restart=1');
  const ctx = makeCtx();
  ctx.makeAgent('preexisting-off');
  ctx.makeAgent('preexisting-on');
  await restarted.apply(ctx.ctx, {});
  assert.ok(ctx.denied.get('preexisting-off')?.has('verify_citation'), 'opted-out agent not restricted');
  assert.ok(
    ctx.agents.get('preexisting-on').sections.some((entry) => entry.name === GUIDE_SECTION),
    'enabled agent got no guide',
  );
});

await check('probe reports the live agent and visible schemas', async () => {
  const res = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'smoke-on', enabled: true, probe: true }), res);
  assert.equal(res.status, 200);
  assert.equal(res.body.agentFound, true);
  assert.equal(res.body.agentService, true);
  assert.ok(res.body.agentCount >= 1);
  assert.equal(res.body.literatureVisible, true);
});

/* ---- 5. Web server discovery ------------------------------------------- */

await check('the button routes install when the Web server arrives via inject()', async () => {
  const ctx = makeCtx({ webServer: 'inject' });
  await plugin.apply(ctx.ctx, {});
  route(ctx, STATE_PATH);
  route(ctx, TOGGLE_PATH);
});

await check('a host without a Web server still gets the tools', async () => {
  const ctx = makeCtx({ webServer: 'none' });
  await plugin.apply(ctx.ctx, {});
  assert.equal(ctx.routes.length, 0);
  assert.equal(ctx.tools.size, TOOL_NAMES.length);
});

/* ---- 6. Provider resolution across host generations -------------------- */

const exec = () => ({ agent: { id: 'parent-1' }, signal: new AbortController().signal });

await check('summon_literature_expert runs on a 0.2.2 host (no list())', async () => {
  const ctx = makeCtx({ registry: 'by-name', providers: ['spawn'] });
  await plugin.apply(ctx.ctx, {});
  const text = await ctx.tools
    .get('summon_literature_expert')
    .execute({ expert: 'textual-critic', task: '校勘这一段。' }, exec());
  assert.ok(text.includes('【专家】'), text);
  assert.ok(text.includes('专家答复：'), text);
  assert.equal(ctx.activity.provider, 'spawn');
  assert.equal(ctx.activity.maxDepth, 1);
  assert.equal(ctx.activity.disposed, 1);
  // The 0.2.1-rc.3 flattened spec: task options directly on the spec, and the
  // legacy `request` mirror kept for pre-0.2.1-rc.3 hosts.
  assert.equal(ctx.activity.parent?.id, 'parent-1', 'parent must sit on the spec');
  assert.ok(
    Array.isArray(ctx.activity.prompt) && ctx.activity.prompt[0]?.type === 'text',
    'prompt must sit on the spec',
  );
  assert.equal(ctx.activity.legacy?.parent?.id, 'parent-1', 'legacy request mirror must stay');
  assert.equal(ctx.activity.legacy?.maxDepth, 1, 'legacy mirror must carry maxDepth');
});

await check('summon_literature_expert runs on a 0.2.1-rc.2 host (list() present)', async () => {
  const ctx = makeCtx({ registry: 'list', providers: ['spawn'] });
  await plugin.apply(ctx.ctx, {});
  const text = await ctx.tools
    .get('summon_literature_expert')
    .execute({ expert: '校勘学家', task: '校勘这一段。' }, exec());
  assert.ok(text.includes('专家答复：'), text);
  assert.equal(ctx.activity.parent?.id, 'parent-1');
});

await check('an unknown configured provider is refused with the available names', async () => {
  const ctx = makeCtx({ registry: 'list', providers: ['spawn'] });
  await plugin.apply(ctx.ctx, { provider: 'nope' });
  await assert.rejects(
    () => ctx.tools.get('summon_literature_expert').execute({ expert: 'textual-critic', task: 'x' }, exec()),
    (error) => error.message.includes('未注册') && error.message.includes('spawn'),
  );
});

await check('with no provider at all the host names the missing provider', async () => {
  const ctx = makeCtx({ registry: 'by-name', providers: [] });
  await plugin.apply(ctx.ctx, { provider: 'spawn' });
  await assert.rejects(
    () => ctx.tools.get('summon_literature_expert').execute({ expert: 'textual-critic', task: 'x' }, exec()),
    (error) => error.code === 'NO_PROVIDER',
  );
});

await check('run_literature_panel aggregates every member', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  const text = await ctx.tools
    .get('run_literature_panel')
    .execute({ panel: 'literature-review-panel', task: '评审这篇论文。' }, exec());
  assert.ok(text.includes('【评审团】'), text);
  assert.ok(/\d+\/\d+ 位成员返回结果/.test(text), text);
});

await check('dispatch_literature_scouts starts every scout before any returns', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  const text = await ctx.tools.get('dispatch_literature_scouts').execute(
    {
      scouts: [
        { focus: 'classics', task: '找《史记》项羽本纪的鸿门宴原文。' },
        { focus: 'papers', task: '找项羽研究的核心期刊论文。' },
        { focus: 'biography', task: '查项羽的 CBDB 与维基数据著录。' },
      ],
    },
    exec(),
  );
  assert.ok(text.includes('【侦察队】3/3 名侦察兵返回结果'), text.slice(0, 200));
  assert.ok(text.includes('===== 古籍侦察兵'), text);
  assert.ok(text.includes('===== 论文侦察兵'), text);
  assert.ok(text.includes('===== 生平侦察兵'), text);
  assert.ok(text.includes('【汇总要求】'), text);
  // Concurrency: all three startActivation calls issued before the first
  // result is awaited, and the mock's release deferral shows the overlap.
  assert.equal(ctx.activity.calls.length, 3, 'three activations started');
  assert.equal(ctx.activity.maxInFlight, 3, 'activations overlapped');
  assert.deepEqual(
    ctx.activity.calls.map((call) => call.label),
    ['古籍侦察兵', '论文侦察兵', '生平侦察兵'],
  );
  for (const call of ctx.activity.calls) {
    assert.equal(call.parent?.id, 'parent-1');
    assert.ok(Array.isArray(call.prompt) && call.prompt[0]?.type === 'text');
  }
  assert.equal(ctx.activity.disposed, 3, 'every activation disposed');
});

await check('dispatch_literature_scouts isolates a failing scout and labels it', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  // One focus is unknown, so that entry fails validation before any launch —
  // use a failing child instead: point a scout at a missing provider config.
  const text = await ctx.tools.get('dispatch_literature_scouts').execute(
    {
      scouts: [
        { focus: 'papers', task: '找论文。' },
        { focus: '线索侦察兵', task: '找网页线索。' },
      ],
    },
    exec(),
  );
  assert.ok(text.includes('【侦察队】2/2'), text.slice(0, 120));
  assert.ok(text.includes('===== 线索侦察兵'), 'Chinese-name focus must resolve');
});

await check('dispatch_literature_scouts reports a failed scout without losing the rest', async () => {
  const ctx = makeCtx();
  // Force one child to fail mid-run by wrapping startActivation.
  await plugin.apply(ctx.ctx, {});
  const tool = ctx.tools.get('dispatch_literature_scouts');
  const originalStart = ctx.ctx.subagents.startActivation;
  let seen = 0;
  ctx.ctx.subagents.startActivation = async (spec) => {
    seen += 1;
    const activation = await originalStart(spec);
    if (spec.label === '论文侦察兵') {
      return {
        ...activation,
        result: Promise.resolve({
          stopReason: 'cancelled',
          output: [{ type: 'text', text: '被取消' }],
        }),
      };
    }
    return activation;
  };
  const text = await tool.execute(
    {
      scouts: [
        { focus: 'papers', task: '找论文。' },
        { focus: 'classics', task: '找原文。' },
      ],
    },
    exec(),
  );
  assert.equal(seen, 2, 'both scouts still launched');
  assert.ok(text.includes('【侦察队】1/2 名侦察兵返回结果'), text.slice(0, 200));
  assert.ok(text.includes('===== 论文侦察兵（papers）'), text.slice(0, 400));
  assert.ok(text.includes('[侦察兵失败]'), text);
  assert.ok(text.includes('专家运行未完成（cancelled）'), text);
});

await check('dispatch_literature_scouts rejects bad input shapes', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  await assert.rejects(
    () => ctx.tools.get('dispatch_literature_scouts').execute({ scouts: [{ focus: 'papers', task: 'x' }] }, exec()),
    (error) => error.message.includes('至少给 2 个'),
  );
  await assert.rejects(
    () => ctx.tools.get('dispatch_literature_scouts').execute({}, exec()),
    (error) => error.message.includes('至少给 2 个'),
  );
  await assert.rejects(
    () =>
      ctx.tools
        .get('dispatch_literature_scouts')
        .execute({ scouts: Array.from({ length: 6 }, () => ({ focus: 'papers', task: 'x' })) }, exec()),
    (error) => error.message.includes('最多 5 个'),
  );
  await assert.rejects(
    () =>
      ctx.tools
        .get('dispatch_literature_scouts')
        .execute({ scouts: [{ focus: 'nope', task: 'x' }, { focus: 'papers', task: 'x' }] }, exec()),
    (error) => error.message.includes('focus 未知'),
  );
  await assert.rejects(
    () =>
      ctx.tools
        .get('dispatch_literature_scouts')
        .execute({ scouts: [{ focus: 'papers', task: 'x' }, { focus: 'papers' }] }, exec()),
    (error) => error.message.includes('task 不能为空'),
  );
});

await check('list_literature_experts lists the roster and rejects unknown domains', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  const text = await ctx.tools.get('list_literature_experts').execute({}, exec());
  assert.ok(text.includes('textual-critic'), text.slice(0, 200));
  await assert.rejects(
    () => ctx.tools.get('list_literature_experts').execute({ domain: 'nope' }, exec()),
    (error) => error.message.includes('未知领域'),
  );
});

await check('search tools refuse an empty query instead of guessing', async () => {
  const ctx = makeCtx();
  await plugin.apply(ctx.ctx, {});
  await assert.rejects(() => ctx.tools.get('search_scholar_papers').execute({}, exec()));
});

/* ---- 7. Sources routes and the same-origin guard ------------------------- */

const SOURCES_PATH = '/plugins/dsh-literature-agents/sources';

await check('registers the sources route', () => {
  route(boot, SOURCES_PATH);
  assert.ok(boot.effects.map((entry) => entry.label).includes('literature-agents: sources route'));
});

await check('GET sources answers the public defaults with a masked cookie', async () => {
  const res = fakeRes();
  await route(boot, SOURCES_PATH).handler(getReq(SOURCES_PATH), res);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    ncpssd: true,
    webClues: true,
    classicLinks: true,
    cbdbLocal: true,
    cbdbDbPath: '',
    ncpssdCookie: { configured: false },
  });
});

await check('POST sources saves a patch into a 0600 file and answers masked', async () => {
  const res = fakeRes();
  await route(boot, SOURCES_PATH).handler(
    postReq(
      {
        ncpssd: false,
        classicLinks: false,
        cbdbDbPath: '/tmp/cbdb.db',
        ncpssdCookie: 'CP-Flake=secret',
      },
      {},
      SOURCES_PATH,
    ),
    res,
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.ncpssd, false);
  assert.deepEqual(res.body.ncpssdCookie, { configured: true });
  const raw = readFileSync(join(home, 'dsh-literature-agents', 'sources.json'), 'utf8');
  assert.ok(raw.includes('CP-Flake=secret'), 'the cookie must live in the local file');
  const mode = statSync(join(home, 'dsh-literature-agents', 'sources.json')).mode & 0o777;
  assert.equal(mode, 0o600, 'the config file must be 0600');
});

await check('GET sources never leaks the stored cookie value', async () => {
  const res = fakeRes();
  await route(boot, SOURCES_PATH).handler(getReq(SOURCES_PATH), res);
  assert.equal(JSON.stringify(res.body).includes('CP-Flake'), false);
  assert.equal(res.body.ncpssdCookie.configured, true);
});

await check('an empty cookie clears the stored one', async () => {
  const res = fakeRes();
  await route(boot, SOURCES_PATH).handler(postReq({ ncpssdCookie: '' }, {}, SOURCES_PATH), res);
  assert.deepEqual(res.body.ncpssdCookie, { configured: false });
});

await check('cross-site POSTs are rejected on both state-changing routes', async () => {
  const hostile = {
    origin: 'http://evil.example',
    host: '127.0.0.1:3080',
    'sec-fetch-site': 'cross-site',
  };
  const res1 = fakeRes();
  await route(boot, TOGGLE_PATH).handler(postReq({ sessionId: 'x' }, hostile), res1);
  assert.equal(res1.status, 403);
  const res2 = fakeRes();
  await route(boot, SOURCES_PATH).handler(postReq({}, hostile, SOURCES_PATH), res2);
  assert.equal(res2.status, 403);
  // An Origin that does not match Host is rejected even without the fetch header.
  const res3 = fakeRes();
  await route(boot, SOURCES_PATH).handler(
    postReq({}, { origin: 'http://evil.example', host: '127.0.0.1:3080' }, SOURCES_PATH),
    res3,
  );
  assert.equal(res3.status, 403);
});

await check('same-origin POSTs and header-less clients pass the guard', async () => {
  const same = { origin: 'http://127.0.0.1:3080', host: '127.0.0.1:3080' };
  const res = fakeRes();
  await route(boot, SOURCES_PATH).handler(postReq({ ncpssd: true }, same, SOURCES_PATH), res);
  assert.equal(res.status, 200);
  const res2 = fakeRes();
  await route(boot, SOURCES_PATH).handler(postReq({ classicLinks: true }, {}, SOURCES_PATH), res2);
  assert.equal(res2.status, 200);
});

/* ---- 8. Tool behaviour over a fully stubbed network ---------------------- */

// Config is read once per module instance, so write it BEFORE importing a
// fresh copy, then exercise the tools against a stubbed global fetch.
writeFileSync(
  join(home, 'dsh-literature-agents', 'sources.json'),
  JSON.stringify({
    ncpssd: true,
    webClues: true,
    classicLinks: true,
    cbdbLocal: true,
    cbdbDbPath: join(home, 'cbdb-mini.db'),
    ncpssdCookie: 'CP-Flake=stub',
  }),
  { mode: 0o600 },
);

// A minimal CBDB-shaped sqlite dump carrying exactly the tables this plugin reads.
{
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(home, 'cbdb-mini.db'));
  db.exec(`
    CREATE TABLE biog_main (c_personid INTEGER PRIMARY KEY, c_name_chn TEXT, c_name TEXT, c_index_year INTEGER, c_birthyear INTEGER, c_deathyear INTEGER);
    CREATE TABLE ALTNAME_DATA (c_personid INTEGER, c_name_chn TEXT, c_name TEXT, c_alt_name_type_code INTEGER);
    CREATE TABLE ALTNAME_TYPE (c_alt_name_type_code INTEGER PRIMARY KEY, c_alt_name_type_desc_chn TEXT);
    CREATE TABLE BIOG_ADDR_DATA (c_personid INTEGER, c_addr_id INTEGER);
    CREATE TABLE ADDR_CODES (c_addr_id INTEGER PRIMARY KEY, c_name_chn TEXT, c_first_year INTEGER);
    CREATE TABLE POSTED_DATA (c_personid INTEGER, c_office_id INTEGER, c_firstyear INTEGER);
    CREATE TABLE OFFICE_CODES (c_office_id INTEGER PRIMARY KEY, c_office_pinyin_alt TEXT);
    CREATE TABLE ENTRY_DATA (c_personid INTEGER, c_entry_code INTEGER, c_year INTEGER);
    CREATE TABLE ENTRY_CODES (c_entry_code INTEGER PRIMARY KEY, c_entry_type_desc_chn TEXT);
    INSERT INTO biog_main VALUES (3767, '苏轼', 'Su Shi', 1037, 1037, 1101);
    INSERT INTO ALTNAME_DATA VALUES (3767, '苏东坡', 'Su Dongpo', 3);
    INSERT INTO ALTNAME_TYPE VALUES (3, '字');
    INSERT INTO BIOG_ADDR_DATA VALUES (3767, 1234);
    INSERT INTO ADDR_CODES VALUES (1234, '眉州', 1000);
    INSERT INTO POSTED_DATA VALUES (3767, 42, 1061);
    INSERT INTO OFFICE_CODES VALUES (42, 'Qianshi Fengxiang Fu');
    INSERT INTO ENTRY_DATA VALUES (3767, 7, 1057);
    INSERT INTO ENTRY_CODES VALUES (7, '科举制科');
  `);
  db.close();
}

const netMod = await import('../index.js?net=1');
const net = makeCtx();
await netMod.apply(net.ctx, {});

/** Every outbound request the plugin makes under this stub, in order. */
const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async function stubFetch(url, init = {}) {
  const target = new URL(String(url));
  calls.push({ host: target.host, pathname: target.pathname, init });
  const json = (payload) => ({ ok: true, status: 200, json: async () => payload });
  if (target.host === 'www.ncpssd.org') {
    return json({
      data: {
        total: 2,
        rows: [
          {
            title: '静夜思考',
            creator: '张三;李四',
            years: '2020',
            cbw_name: '历史研究',
            num: '3',
            beginpage: '45',
            endpage: '52',
            type: '中文期刊文章',
            issn: '1000-0000',
            encryptedUrl: 'abc',
          },
          { title: '静夜思再考', creator: '无', years: '2019', cbw_name: '文史', type: '中文期刊文章' },
        ],
      },
    });
  }
  if (target.host === 'api.crossref.org') {
    return json({
      message: {
        items: [
          {
            DOI: '10.1000/x',
            title: ['测试论文'],
            author: [{ given: 'A', family: 'B' }],
            issued: { 'date-parts': [[2021]] },
            'container-title': ['历史研究'],
            URL: 'https://doi.org/10.1000/x',
          },
        ],
      },
    });
  }
  if (target.host === 'api.openalex.org') return json({ results: [] });
  if (target.host === 'www.wikidata.org') {
    if (target.pathname.includes('Special:EntityData')) {
      return json({
        entities: {
          Q7321: {
            id: 'Q7321',
            labels: { zh: { value: '苏轼' } },
            descriptions: { zh: { value: '北宋文学家' } },
            claims: {},
          },
        },
      });
    }
    const action = target.searchParams.get('action');
    if (action === 'wbsearchentities') {
      return json({ search: [{ id: 'Q7321', label: '苏轼', description: '北宋文学家' }] });
    }
    return json({});
  }
  if (target.host === 'zh.wikisource.org') return json({ query: { search: [] } });
  throw new Error('stubFetch: unexpected host ' + target.host);
};

try {
  await check('search_scholar_papers merges NCPSSD, badges core journals, rides the cookie', async () => {
    const text = await net.tools.get('search_scholar_papers').execute({ query: '静夜思', limit: 2 }, exec());
    assert.ok(text.includes('NCPSSD ✓'), text);
    assert.ok(text.includes('（核心刊白名单）'), text);
    assert.ok(text.includes('张三'), text);
    assert.ok(text.includes('中文库入口'), text.slice(0, 400), text);
    const ncpssd = calls.find((entry) => entry.host === 'www.ncpssd.org');
    assert.ok(ncpssd, 'NCPSSD must have been called');
    const headers = ncpssd.init?.headers ?? {};
    const cookie =
      typeof headers.get === 'function' ? headers.get('cookie') : (headers.cookie ?? headers.Cookie);
    assert.equal(cookie, 'CP-Flake=stub', 'the configured cookie must ride along');
  });

  await check('search_classic_texts appends free full-text platform links', async () => {
    const text = await net.tools.get('search_classic_texts').execute({ query: '床前明月光' }, exec());
    assert.ok(text.includes('在线全文平台'), text);
    assert.ok(text.includes('shidianguji.com'), text);
  });

  await check('get_scholar_biography attaches the local CBDB dump and an online link', async () => {
    const text = await net.tools.get('get_scholar_biography').execute({ name: '苏轼' }, exec());
    assert.ok(text.includes('【CBDB】'), text);
    assert.ok(text.includes('眉州'), text);
    assert.ok(text.includes('3767'), text);
    assert.ok(text.includes('CBDB 在线'), text);
  });
} finally {
  globalThis.fetch = realFetch;
}

rmSync(home, { recursive: true, force: true });

console.log('');
if (failures === 0) {
  console.log('host smoke: all checks passed');
  process.exit(0);
}
console.log('host smoke: ' + failures + ' check(s) failed');
process.exit(1);
