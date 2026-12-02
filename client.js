// dsh-literature-agents — browser half.
//
// Two surfaces:
//  1. The literature switch in the composer tool row: whether the literature
//     tools and their standing guide are available in THIS conversation. The
//     Host half that owns the state and the gate is `index.js` in this same
//     package, which serves the state/toggle routes under
//     /plugins/dsh-literature-agents.
//  2. A "数据源" page in the app Settings (slot `settings.section`): which
//     literature sources are on (NCPSSD, web clues, classic-platform links,
//     CBDB local dump), where the CBDB SQLite file lives, and an optional
//     NCPSSD cookie for institutional mirrors. Secrets are write-only here:
//     the page can set or clear the cookie but the Host never sends it back,
//     only a `configured` flag.
//
// The switch button is deliberately the only control for that choice: it
// decides what the model can see and fetch, so the agent must not be able to
// flip it on its own. There is no tool for that, by design. The settings page
// is likewise user-owned — it lives where the other preferences live, not in
// the composer.

window.__ModuleLoader__.load({
  // Must equal the package name: the Host composes this module into the Web
  // boot graph under the package that declares `dsh.client`.
  id: 'dsh-literature-agents',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Host routes served by dsh-literature-agents. */
    const ROUTE = '/plugins/dsh-literature-agents';
    /** Compact controls at the left of the composer tool row. */
    const SLOT = 'conversation.input.left';
    /** This module's entry inside that slot. */
    const ENTRY_TOGGLE = 'literature-toggle';
    /** This module's settings-page section id. */
    const SECTION_ID = 'literature-sources';

// Host theme tokens only: both surfaces must read as part of the app in
// light and dark themes. The settings page follows the shipped cards look
// (rounded cards, hairline borders, focus rings) like the other settings
// sections.
    const CSS = [
      // Composer switch.
      '.dslt-btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 8px;',
      'border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:transparent;',
      'color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1;',
      'cursor:pointer;white-space:nowrap;opacity:.72;',
      'transition:opacity .15s,color .15s,border-color .15s}',
      '.dslt-btn:hover:not(:disabled){opacity:1}',
      '.dslt-btn[data-on="1"]{opacity:1;color:var(--dsw-alias-brand-primary);',
      'border-color:var(--dsw-alias-brand-primary)}',
      '.dslt-btn[data-failed="1"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dslt-btn:disabled{cursor:progress}',
      '.dslt-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dslt-icon{flex:none;width:14px;height:14px;display:block}',
      '.dslt-label{flex:none}',
      '.dslt-dot{flex:none;width:6px;height:6px;border-radius:50%;',
      'background:var(--dsw-alias-state-idle-primary)}',
      '.dslt-btn[data-on="1"] .dslt-dot{background:var(--dsw-alias-brand-primary)}',
      // Settings page — page scaffold.
      '.dslt-set{display:flex;flex-direction:column;gap:14px;max-width:760px;',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5}',
      '.dslt-set-head{display:flex;flex-direction:column;gap:4px}',
      '.dslt-set-title{display:flex;align-items:center;gap:8px;margin:0;',
      'font-size:16px;font-weight:600;line-height:24px}',
      '.dslt-set-title .dslt-icon{width:18px;height:18px;color:var(--dsw-alias-brand-primary)}',
      '.dslt-set-sub{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px}',
      // Card.
      '.dslt-card{display:flex;flex-direction:column;gap:12px;padding:14px 16px;',
      'border:1px solid var(--dsw-alias-border-l2);border-radius:12px;',
      'background:var(--dsw-alias-card-fill,transparent)}',
      '.dslt-card-head{display:flex;align-items:center;gap:6px;min-height:20px}',
      '.dslt-card-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.dslt-card-hint{margin-left:auto;color:var(--dsw-alias-label-tertiary);',
      'font-size:11px;white-space:nowrap}',
      // Source toggle rows: a card per row, title + description + real switch.
      '.dslt-src{display:flex;align-items:flex-start;gap:12px;padding:10px 12px;',
      'border:1px solid var(--dsw-alias-border-l2);border-radius:10px;',
      'transition:border-color .15s,background-color .15s}',
      '.dslt-src:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.dslt-src[data-on="1"]{border-color:var(--dsw-alias-brand-primary)}',
      '.dslt-src-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}',
      '.dslt-src-title{font-weight:600;font-size:13px;line-height:20px;',
      'display:flex;align-items:center;gap:6px}',
      '.dslt-src-badge{flex:none;font-size:10px;font-weight:600;letter-spacing:.02em;',
      'padding:1px 6px;border-radius:999px;',
      'border:1px solid var(--dsw-alias-border-l2);',
      'color:var(--dsw-alias-label-tertiary)}',
      '.dslt-src[data-on="1"] .dslt-src-badge{color:var(--dsw-alias-brand-primary);',
      'border-color:var(--dsw-alias-brand-primary)}',
      '.dslt-src-desc{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      // iOS-style switch.
      '.dslt-sw{position:relative;flex:none;width:34px;height:20px;',
      'margin-top:1px;cursor:pointer}',
      '.dslt-sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer}',
      '.dslt-sw-track{position:absolute;inset:0;border-radius:999px;',
      'background:var(--dsw-alias-fill-l2,var(--dsw-alias-border-l1));transition:background .15s}',
      '.dslt-sw input:checked ~ .dslt-sw-track{background:var(--dsw-alias-brand-primary)}',
      '.dslt-sw input:focus-visible ~ .dslt-sw-track{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dslt-sw-thumb{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;',
      'background:var(--dsw-alias-switch-thumb,#fff);',
      'box-shadow:0 1px 2px rgba(0,0,0,.2);transition:transform .15s}',
      '.dslt-sw input:checked ~ .dslt-sw-thumb{transform:translateX(14px)}',
      '.dslt-sw input:disabled ~ .dslt-sw-track{opacity:.5}',
      // Inputs.
      '.dslt-field{display:flex;flex-direction:column;gap:5px;min-width:0}',
      '.dslt-fieldlabel{display:flex;align-items:center;gap:6px;font-size:12px;',
      'color:var(--dsw-alias-label-secondary);font-weight:500}',
      '.dslt-input,.dslt-textarea{box-sizing:border-box;width:100%;min-height:32px;padding:6px 10px;',
      'border-radius:8px;border:1px solid var(--dsw-alias-border-l2);',
      'background:var(--dsw-alias-bg-layer-1,transparent);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none;',
      'transition:border-color .15s}',
      '.dslt-input:focus,.dslt-textarea:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.dslt-input::placeholder,.dslt-textarea::placeholder{color:var(--dsw-alias-label-tertiary)}',
      '.dslt-textarea{min-height:64px;resize:vertical;line-height:18px}',
      '.dslt-inputnote{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-tertiary);',
      'font-size:11px;line-height:16px}',
      // Footer actions.
      '.dslt-actions{display:flex;align-items:center;gap:10px;margin-top:2px;flex-wrap:wrap}',
      '.dslt-save{height:30px;padding:0 16px;border:none;border-radius:8px;cursor:pointer;',
      'background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));',
      'color:var(--dsw-alias-label-on-color,var(--dsw-alias-label-primary-foreground,#fff));',
      'font:inherit;font-size:12px;font-weight:600}',
      '.dslt-save:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary))}',
      '.dslt-save:disabled{cursor:progress;opacity:.6}',
      '.dslt-save:focus-visible,.dslt-clear:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.dslt-clear{height:30px;padding:0 12px;border-radius:8px;cursor:pointer;background:transparent;',
      'border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:12px}',
      '.dslt-clear:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '.dslt-status{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.dslt-status[data-kind="ok"]{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-brand-primary))}',
      '.dslt-status[data-kind="error"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dslt-cookiechip{display:inline-flex;align-items:center;gap:5px;font-size:11px;',
      'padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);',
      'color:var(--dsw-alias-label-tertiary)}',
      '.dslt-cookiechip[data-set="1"]{color:var(--dsw-alias-state-success-primary,var(--dsw-alias-brand-primary));',
      'border-color:currentColor}',
      // Narrow settings panels: stack the source rows' chrome.
      '@container (max-width:480px){.dslt-src{flex-direction:column;align-items:stretch}}',
      '.dslt-src .dslt-sw{align-self:flex-start}',
    ].join('');

    /** Scoped style tag for the settings page (injected once, idempotent). */
    function ensureSettingsCss() {
      if (typeof document === 'undefined') return;
      if (document.querySelector('style[data-plugin-css="dsh-literature-agents/settings.css"]') !== null) return;
      const tag = document.createElement('style');
      tag.dataset.plugin = 'dsh-literature-agents';
      tag.dataset.pluginCss = 'dsh-literature-agents/settings.css';
      tag.textContent = CSS;
      document.head.appendChild(tag);
    }

    /** One row of the sources card: what the toggle gates and why you'd care. */
    const SWITCH_ROWS = [
      {
        key: 'ncpssd',
        title: 'NCPSSD 中文期刊题录',
        desc: '国家哲学社会科学文献中心题录检索（免登录，限速节流；命中核心刊打标）。',
      },
      {
        key: 'webClues',
        title: '平台线索（site: 搜索）',
        desc: '结构化源查不到时，用网页搜索在 CNKI / 万方 / 维普 站内找线索链接（不抓取站点本身）。',
      },
      {
        key: 'classicLinks',
        title: '古籍全文平台入口',
        desc: '古籍检索结果尾部附识典古籍、ctext、殆知阁等免费全文平台的检索链接。',
      },
      {
        key: 'cbdbLocal',
        title: 'CBDB 本地库',
        desc: '配置 SQLite 文件路径后，「学人生平」附 CBDB 结构化著录（编号、别名、里贯、仕宦、入仕）。',
      },
    ];

    /** The book glyph, drawn inline so the button needs no asset request. */
    function BookIcon() {
      return h(
        'svg',
        {
          className: 'dslt-icon',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4 5.5h6.2c1.1 0 1.8.7 1.8 1.7V20c0-.9-.7-1.6-1.6-1.6H4z' }),
        h('path', { d: 'M20 5.5h-6.2c-1.1 0-1.8.7-1.8 1.7V20c0-.9.7-1.6 1.6-1.6H20z' }),
        h('path', { d: 'M7 9h3M7 12.5h3M15 9h2.5M15 12.5h2.5' }),
      );
    }

    /** The gear glyph. */
    function GearIcon() {
      return h(
        'svg',
        {
          className: 'dslt-icon',
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('circle', { cx: 12, cy: 12, r: 3.2 }),
        h('path', {
          d: 'M12 2.8v3M12 18.2v3M21.2 12h-3M5.8 12h-3M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1M18.5 18.5l-2.1-2.1M7.6 7.6L5.5 5.5',
        }),
      );
    }

    /** @returns {Promise<any>} the current public sources config, or null */
    function readSources() {
      return fetch(ROUTE + '/sources', { cache: 'no-store' }).then(function (response) {
        return response.ok ? response.json() : null;
      });
    }

    /** @param {Record<string, unknown>} patch
     * @returns {Promise<any>} the config after applying the patch, or null
     */
    function saveSources(patch) {
      return fetch(ROUTE + '/sources', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      }).then(function (response) {
        return response.ok ? response.json() : null;
      });
    }

    /** @param {string} sessionId */
    function readState(sessionId) {
      return fetch(ROUTE + '/state?session=' + encodeURIComponent(sessionId), {
        cache: 'no-store',
      }).then(function (response) {
        return response.ok ? response.json() : null;
      });
    }

    /** @param {string} sessionId */
    function flipState(sessionId) {
      return fetch(ROUTE + '/toggle', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: sessionId }),
      }).then(function (response) {
        return response.ok ? response.json() : null;
      });
    }

    /**
     * The "数据源" settings page (slot `settings.section`). Reads the public
     * config on mount; the cookie field is write-only (the Host answers with
     * `configured`, never the value itself). The four sources render as
     * labelled cards with iOS-style switches; the CBDB path and the NCPSSD
     * cookie live in their own cards; a single footer saves the draft.
     */
    function SourcesSettingsPage() {
      const [config, setConfig] = React.useState(null);
      const [draft, setDraft] = React.useState(null);
      const [cookieText, setCookieText] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [status, setStatus] = React.useState(null);

      React.useEffect(
        function () {
          let live = true;
          readSources()
            .then(function (answer) {
              if (!live) return;
              if (answer !== null) {
                setConfig(answer);
                setDraft({
                  ncpssd: answer.ncpssd === true,
                  webClues: answer.webClues === true,
                  classicLinks: answer.classicLinks === true,
                  cbdbLocal: answer.cbdbLocal === true,
                  cbdbDbPath: typeof answer.cbdbDbPath === 'string' ? answer.cbdbDbPath : '',
                });
              } else {
                setStatus({ kind: 'error', text: '读取数据源配置失败' });
              }
            })
            .catch(function () {
              if (live) setStatus({ kind: 'error', text: '读取数据源配置失败' });
            });
          return function () {
            live = false;
          };
        },
        [],
      );

      const patchDraft = function (key, value) {
        setDraft(function (previous) {
          return Object.assign({}, previous, { [key]: value });
        });
      };

      const save = function (extra) {
        if (busy || draft === null) return;
        setBusy(true);
        setStatus(null);
        const patch = {
          ncpssd: draft.ncpssd,
          webClues: draft.webClues,
          classicLinks: draft.classicLinks,
          cbdbLocal: draft.cbdbLocal,
          cbdbDbPath: draft.cbdbDbPath.trim(),
        };
        if (extra && typeof extra.ncpssdCookie === 'string') {
          patch.ncpssdCookie = extra.ncpssdCookie;
        }
        saveSources(patch)
          .then(function (answer) {
            if (answer !== null) {
              setConfig(answer);
              setStatus({ kind: 'ok', text: '已保存，下一轮对话生效' });
            } else {
              setStatus({ kind: 'error', text: '保存失败' });
            }
          })
          .catch(function () {
            setStatus({ kind: 'error', text: '保存失败' });
          })
          .finally(function () {
            setBusy(false);
          });
      };

      const cookieConfigured = config !== null && config.ncpssdCookie?.configured === true;

      const sourceCard = function (row) {
        const on = draft !== null && draft[row.key] === true;
        return h(
          'label',
          { key: row.key, className: 'dslt-src', 'data-on': on ? '1' : '0' },
          h(
            'span',
            { className: 'dslt-src-main' },
            h(
              'span',
              { className: 'dslt-src-title' },
              h('span', { className: 'dslt-src-name' }, row.title),
              h('span', { className: 'dslt-src-badge' }, on ? '开启' : '关闭'),
            ),
            h('span', { className: 'dslt-src-desc' }, row.desc),
          ),
          h(
            'span',
            { className: 'dslt-sw' },
            h('input', {
              type: 'checkbox',
              role: 'switch',
              'aria-label': row.title,
              checked: on,
              disabled: draft === null,
              onChange: function (event) {
                patchDraft(row.key, event.target.checked);
              },
            }),
            h('span', { className: 'dslt-sw-track', 'aria-hidden': 'true' }),
            h('span', { className: 'dslt-sw-thumb', 'aria-hidden': 'true' }),
          ),
        );
      };

      return h(
        'div',
        { className: 'dslt-set' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'dslt-set-head' },
          h(
            'h2',
            { className: 'dslt-set-title' },
            BookIcon(),
            '文献数据源',
          ),
          h(
            'p',
            { className: 'dslt-set-sub' },
            '控制九个文献工具实际访问的来源；改动保存后下一轮对话生效。全部关闭时回到仅 Crossref / OpenAlex / Wikidata / 维基文库的基本面。',
          ),
        ),
        config === null || draft === null
          ? h('p', { className: 'dslt-status' }, '正在读取数据源配置…')
          : h(
              React.Fragment,
              null,
              h(
                'div',
                { className: 'dslt-card' },
                h(
                  'div',
                  { className: 'dslt-card-head' },
                  h('span', { className: 'dslt-card-title' }, '来源开关'),
                  h('span', { className: 'dslt-card-hint' }, '按工具生效'),
                ),
                SWITCH_ROWS.map(sourceCard),
              ),
              h(
                'div',
                { className: 'dslt-card' },
                h(
                  'div',
                  { className: 'dslt-card-head' },
                  h('span', { className: 'dslt-card-title' }, 'CBDB 本地库'),
                  h('span', { className: 'dslt-card-hint' }, '哈佛 CBDB 项目'),
                ),
                h(
                  'div',
                  { className: 'dslt-field' },
                  h('span', { className: 'dslt-fieldlabel' }, 'SQLite 文件路径'),
                  h('input', {
                    className: 'dslt-input',
                    type: 'text',
                    value: draft.cbdbDbPath,
                    placeholder: '/home/you/cbdb_sqlite.db（留空关闭）',
                    onChange: function (event) {
                      patchDraft('cbdbDbPath', event.target.value);
                    },
                  }),
                  h(
                    'span',
                    { className: 'dslt-inputnote' },
                    '指向 CBDB 官方 SQLite dump（只读打开）；配置后「学人生平」会在 Wikidata 之外附 CBDB 结构化著录（编号、别名、里贯、仕宦、入仕）。',
                  ),
                ),
              ),
              h(
                'div',
                { className: 'dslt-card' },
                h(
                  'div',
                  { className: 'dslt-card-head' },
                  h('span', { className: 'dslt-card-title' }, 'NCPSSD 访问凭证'),
                  h(
                    'span',
                    { className: 'dslt-cookiechip', 'data-set': cookieConfigured ? '1' : '0' },
                    cookieConfigured ? '已保存 ✓' : '未设置',
                  ),
                ),
                h(
                  'div',
                  { className: 'dslt-field' },
                  h('span', { className: 'dslt-fieldlabel' }, 'Cookie（可选，只写）'),
                  h('textarea', {
                    className: 'dslt-textarea',
                    value: cookieText,
                    placeholder: '机构镜像需要登录时，粘贴完整 Cookie 请求头',
                    onChange: function (event) {
                      setCookieText(event.target.value);
                    },
                  }),
                  h(
                    'span',
                    { className: 'dslt-inputnote' },
                    '仅保存在本机配置文件（0600 权限）；保存后不再回显，粘贴新值即覆盖，「清除」发送空串。',
                  ),
                ),
              ),
              h(
                'div',
                { className: 'dslt-actions' },
                h(
                  'button',
                  { type: 'button', className: 'dslt-save', disabled: busy, onClick: function () {
                      save(cookieText.trim() === '' ? null : { ncpssdCookie: cookieText.trim() });
                    } },
                  busy ? '保存中…' : '保存',
                ),
                cookieConfigured
                  ? h(
                      'button',
                      { type: 'button', className: 'dslt-clear', disabled: busy, onClick: function () {
                          setCookieText('');
                          save({ ncpssdCookie: '' });
                        } },
                      '清除 cookie',
                    )
                  : null,
                status !== null
                  ? h('span', { className: 'dslt-status', 'data-kind': status.kind }, status.text)
                  : null,
              ),
            ),
      );
    }

    /**
     * The switch. `enabled === null` means the Host has not answered yet, so the
     * button shows a muted reading state and a click retries instead of guessing.
     */
    function LiteratureToggle(props) {
      const sessionId = typeof props.sessionId === 'string' ? props.sessionId : '';
      const [enabled, setEnabled] = React.useState(null);
      const [busy, setBusy] = React.useState(false);
      const [failed, setFailed] = React.useState(false);

      React.useEffect(
        function () {
          if (sessionId === '') return undefined;
          let live = true;
          setEnabled(null);
          setFailed(false);
          readState(sessionId)
            .then(function (answer) {
              if (!live) return;
              if (answer !== null && typeof answer.enabled === 'boolean') {
                setEnabled(answer.enabled);
              } else {
                setFailed(true);
              }
            })
            .catch(function () {
              if (live) setFailed(true);
            });
          return function () {
            live = false;
          };
        },
        [sessionId],
      );

      const toggle = function () {
        if (busy || sessionId === '') return;
        setBusy(true);
        setFailed(false);
        const request = enabled === null ? readState(sessionId) : flipState(sessionId);
        request
          .then(function (answer) {
            if (answer !== null && typeof answer.enabled === 'boolean') {
              setEnabled(answer.enabled);
            } else {
              setFailed(true);
            }
          })
          .catch(function () {
            setFailed(true);
          })
          .finally(function () {
            setBusy(false);
          });
      };

      const on = enabled === true;
      const title = failed
        ? '古籍插件状态读取失败：点击重试'
        : on
          ? '古籍插件已开启（本对话）：点击关闭，下一轮生效'
          : enabled === false
            ? '古籍插件已关闭（本对话）：点击开启'
            : '正在读取古籍插件状态…';

      const button = h(
        'button',
        {
          type: 'button',
          className: 'dslt-btn',
          role: 'switch',
          'aria-checked': on,
          'aria-label': title,
          title: title,
          'data-on': on ? '1' : '0',
          'data-failed': failed ? '1' : '0',
          disabled: busy,
          onClick: toggle,
        },
        BookIcon(),
        h('span', { className: 'dslt-label' }, '古籍'),
        h('span', { className: 'dslt-dot' }),
      );

      return h(React.Fragment, null, h('style', null, CSS), button);
    }

    return {
      inject: ['slots'],
      apply: function (ctx) {
        ctx.slots.inject(SLOT, function () {
          return ctx.slots.register(
            { name: SLOT, id: ENTRY_TOGGLE, order: 20 },
            LiteratureToggle,
          );
        });
        ctx.slots.inject('settings.section', function () {
          return ctx.slots.register(
            {
              name: 'settings.section',
              id: SECTION_ID,
              order: 26,
              label: '文献数据源',
            },
            SourcesSettingsPage,
          );
        });
      },
    };
  },
});
