// dsh-literature-agents — browser half.
//
// Two compact controls in the composer tool row:
//  1. The literature switch: whether the literature tools and their standing
//     guide are available in THIS conversation. The Host half that owns the
//     state and the gate is `index.js` in this same package, which serves the
//     state/toggle routes under /plugins/dsh-literature-agents.
//  2. A gear opening the data-source panel: which literature sources are on
//     (NCPSSD, web clues, classic-platform links, CBDB local dump), where the
//     CBDB SQLite file lives, and an optional NCPSSD cookie for institutional
//     mirrors. Secrets are write-only here: the panel can set or clear the
//     cookie but the Host never sends it back, only a `configured` flag.
//
// The buttons are deliberately the only controls for these choices: they decide
// what the model can see and fetch, so the agent must not be able to flip them
// on its own. There is no tool for that, by design.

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
    /** This module's entries inside that slot. */
    const ENTRY_TOGGLE = 'literature-toggle';
    const ENTRY_PANEL = 'literature-panel-entry';

    // Host theme tokens only: the controls must read as part of the composer in
    // both light and dark themes.
    const CSS = [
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
      // Floating data-source panel.
      '.dslt-panel{position:fixed;left:12px;bottom:60px;z-index:60;width:340px;max-height:min(70vh,560px);',
      'overflow:auto;padding:14px;border-radius:12px;',
      'background:var(--dsw-alias-bg-primary,#fff);',
      'border:1px solid var(--dsw-alias-border-l1);',
      'box-shadow:0 8px 28px rgba(0,0,0,.16);',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.5}',
      '.dslt-panel h3{margin:0 0 2px;font-size:13px;font-weight:600}',
      '.dslt-panel .dslt-sub{margin:0 0 10px;color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.dslt-row{display:flex;align-items:flex-start;gap:8px;padding:6px 0}',
      '.dslt-row input[type="checkbox"]{margin:2px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary)}',
      '.dslt-rowlabel{display:flex;flex-direction:column;gap:1px}',
      '.dslt-rowtitle{font-weight:600}',
      '.dslt-rowdesc{color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.dslt-field{display:flex;flex-direction:column;gap:3px;margin-top:8px}',
      '.dslt-fieldlabel{font-weight:600}',
      '.dslt-input,.dslt-textarea{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:8px;',
      'border:1px solid var(--dsw-alias-border-l1);background:transparent;',
      'color:var(--dsw-alias-label-primary);font:inherit;font-size:12px}',
      '.dslt-textarea{min-height:56px;resize:vertical}',
      '.dslt-actions{display:flex;align-items:center;gap:8px;margin-top:12px}',
      '.dslt-save{height:28px;padding:0 14px;border:none;border-radius:8px;cursor:pointer;',
      'background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-onbrand,#fff);',
      'font:inherit;font-size:12px;font-weight:600}',
      '.dslt-save:disabled{cursor:progress;opacity:.6}',
      '.dslt-clear{height:28px;padding:0 10px;border-radius:8px;cursor:pointer;background:transparent;',
      'border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);',
      'font:inherit;font-size:12px}',
      '.dslt-status{color:var(--dsw-alias-label-secondary)}',
      '.dslt-status[data-kind="error"]{color:var(--dsw-alias-state-warn-primary)}',
      '.dslt-cookie{color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.dslt-cookie[data-set="1"]{color:var(--dsw-alias-state-ok-primary,var(--dsw-alias-brand-primary))}',
      '.dslt-close{position:absolute;top:8px;right:10px;border:none;background:transparent;cursor:pointer;',
      'color:var(--dsw-alias-label-secondary);font:inherit;font-size:14px;line-height:1;padding:4px}',
    ].join('');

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

    /** One checkbox row of the panel. */
    function SwitchRow(props) {
      return h(
        'label',
        { className: 'dslt-row' },
        h('input', {
          type: 'checkbox',
          checked: props.checked,
          onChange: props.onChange,
        }),
        h(
          'span',
          { className: 'dslt-rowlabel' },
          h('span', { className: 'dslt-rowtitle' }, props.title),
          h('span', { className: 'dslt-rowdesc' }, props.desc),
        ),
      );
    }

    const SWITCH_ROWS = [
      {
        key: 'ncpssd',
        title: 'NCPSSD 中文期刊题录',
        desc: '国家哲学社会科学文献中心题录检索（免登录，限速节流；粘贴 cookie 供机构镜像用）。',
      },
      {
        key: 'webClues',
        title: '平台线索（site: 搜索）',
        desc: '结构化源查不到时，用网页搜索在 CNKI/万方/维普 站内找线索链接。',
      },
      {
        key: 'classicLinks',
        title: '古籍全文平台入口',
        desc: '古籍检索结果尾部附识典古籍、ctext 等免费全文平台入口链接。',
      },
      {
        key: 'cbdbLocal',
        title: 'CBDB 本地库',
        desc: '配置 SQLite 文件路径后，生平查询附 CBDB 结构化著录（别名、里贯、官职、入仕）。',
      },
    ];

    /**
     * The floating data-source panel. Reads the public config on open; the
     * cookie field is write-only (the Host answers with `configured`, never
     * the value itself).
     */
    function SourcesPanel(props) {
      const [config, setConfig] = React.useState(null);
      const [draft, setDraft] = React.useState(null);
      const [cookieText, setCookieText] = React.useState('');
      const [busy, setBusy] = React.useState(false);
      const [status, setStatus] = React.useState(null);

      React.useEffect(
        function () {
          if (!props.open) return undefined;
          let live = true;
          setConfig(null);
          setDraft(null);
          setCookieText('');
          setStatus(null);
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
        [props.open],
      );

      const patchDraft = function (key, value) {
        setDraft(function (previous) {
          const next = Object.assign({}, previous);
          next[key] = value;
          return next;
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
              setStatus({ kind: 'ok', text: '已保存，下一轮生效' });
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

      if (!props.open) return null;
      const cookieConfigured = config !== null && config.ncpssdCookie?.configured === true;

      return h(
        'div',
        { className: 'dslt-panel', role: 'dialog', 'aria-label': '古籍数据源设置' },
        h(
          'button',
          { type: 'button', className: 'dslt-close', 'aria-label': '关闭', onClick: props.onClose },
          '×',
        ),
        h('h3', null, '数据源设置'),
        h('p', { className: 'dslt-sub' }, '控制文献工具实际访问的来源；改动保存后下一轮生效。'),
        config === null || draft === null
          ? h('p', { className: 'dslt-status' }, '正在读取…')
          : h(
              React.Fragment,
              null,
              SWITCH_ROWS.map(function (row) {
                return h(SwitchRow, {
                  key: row.key,
                  checked: draft[row.key],
                  title: row.title,
                  desc: row.desc,
                  onChange: function (event) {
                    patchDraft(row.key, event.target.checked);
                  },
                });
              }),
              h(
                'div',
                { className: 'dslt-field' },
                h('span', { className: 'dslt-fieldlabel' }, 'CBDB SQLite 文件路径'),
                h('input', {
                  className: 'dslt-input',
                  type: 'text',
                  value: draft.cbdbDbPath,
                  placeholder: '/home/you/cbdb.db（留空关闭）',
                  onChange: function (event) {
                    patchDraft('cbdbDbPath', event.target.value);
                  },
                }),
              ),
              h(
                'div',
                { className: 'dslt-field' },
                h('span', { className: 'dslt-fieldlabel' }, 'NCPSSD cookie（可选）'),
                h('textarea', {
                  className: 'dslt-textarea',
                  value: cookieText,
                  placeholder: '粘贴完整 Cookie 请求头；仅本机保存，不再回显',
                  onChange: function (event) {
                    setCookieText(event.target.value);
                  },
                }),
                h(
                  'span',
                  { className: 'dslt-cookie', 'data-set': cookieConfigured ? '1' : '0' },
                  cookieConfigured ? '已保存 cookie ✓（内容不回显）' : '未设置 cookie',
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

    /** The gear that opens the panel above. */
    function SourcesEntry() {
      const [open, setOpen] = React.useState(false);
      return h(
        React.Fragment,
        null,
        h('style', null, CSS),
        h(
          'button',
          {
            type: 'button',
            className: 'dslt-btn',
            'aria-label': '数据源设置',
            'aria-expanded': open,
            title: '数据源设置：NCPSSD / 平台线索 / 古籍平台 / CBDB',
            'data-on': open ? '1' : '0',
            onClick: function () {
              setOpen(function (previous) {
                return !previous;
              });
            },
          },
          GearIcon(),
          h('span', { className: 'dslt-label' }, '数据源'),
        ),
        h(SourcesPanel, { open: open, onClose: function () { setOpen(false); } }),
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
          const disposers = [
            ctx.slots.register(
              { name: SLOT, id: ENTRY_TOGGLE, order: 20 },
              LiteratureToggle,
            ),
            ctx.slots.register(
              { name: SLOT, id: ENTRY_PANEL, order: 21 },
              SourcesEntry,
            ),
          ];
          return function () {
            for (const dispose of disposers) dispose();
          };
        });
      },
    };
  },
});
