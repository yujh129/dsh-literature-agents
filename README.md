<h1 align="center">dsh-literature-agents</h1>

<p align="center">文学与古典文献研究插件 · DeepSeek Harness</p>

<p align="center">
  <a href="https://github.com/yujh129/dsh-literature-agents"><img src="https://img.shields.io/badge/version-1.0.2-4176E6?style=flat-square" alt="version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="MIT license"></a>
  <a href="#兼容性"><img src="https://img.shields.io/badge/DSH-0.2.1--rc.2%20~%200.3.x-3B82F6?style=flat-square" alt="DSH version range"></a>
  <a href="https://github.com/yujh129/dsh-literature-agents/stargazers"><img src="https://img.shields.io/github/stars/yujh129/dsh-literature-agents?label=stars&style=flat-square&color=D9A400" alt="GitHub stars"></a>
</p>

<p align="center"><a href="#安装">安装</a> · <a href="#能力9-个工具">能力</a> · <a href="#专家与评审团">专家</a> · <a href="#使用示例">用法</a> · <a href="#输入区古籍开关">开关</a> · <a href="#配置">配置</a> · <a href="#兼容性">兼容性</a> · <a href="#开发自检">开发</a> · <a href="#english">English</a></p>

给 DeepSeek Harness 加一张文献研究工作台：**10 个工具**（论文检索、学人生平、古籍检索与阅读、有据今译、引文核验、并行侦察队）、**11 位文史专家子代理**、**3 个并行评审团**、一份分层检索与引用核验的研究协议技能，以及输入区一个按对话启停整套能力的**「古籍」开关**。

每个检索类输出都带一行 `数据源：… ✓/✗（原因）`：源失败时如实降级并给出线索，不补造结果、不编 DOI。

## 安装

需要 **DSH ≥ 0.2.1-rc.2**（包内 `engines.dsh` 声明 `>=0.2.1-rc.2 <0.4.0-0`）。不需要手动准备 Node 或 pnpm，宿主会用自己的运行时安装。当前版本按 **0.2.2-rc.5** 的宿主契约对齐：子代理 activation 改用扁平 spec（`parent` / `prompt` / `maxDepth` 直接挂在 spec 上），同时保留旧版嵌套 `request` 镜像字段，因此 0.2.1-rc.2 起的宿主都能召唤专家。

**DSH Desktop**：打开「插件」页 → **Add plugin / 添加插件** → 输入 `github:yujh129/dsh-literature-agents` → 安装 → 点 **Enable now**（立即启用），然后重启 DSH。

桌面版的 profile 由应用自己管理：不要用命令行的 `--profile web` 装（那会装进另一个 profile，桌面版看不到），也不要用 `--profile desktop`（会被拒绝，或要求先完全退出桌面版）。

**普通 `dsh web`**：

```sh
dsh plugin --profile web add github:yujh129/dsh-literature-agents
```

装完重启 `dsh web`。

装完**重启 DSH**（桌面版点侧边栏重启按钮，或整个退出再开）。新开一个对话即可看到工具与输入区开关。

<details>
<summary>其他安装方式 / 更新 / 卸载</summary>

从本地压缩包装（内网或连不上 GitHub 时）：

```sh
dsh plugin --profile web add C:\path\to\dsh-literature-agents-1.0.2.tgz
```

或从 [GitHub Releases](https://github.com/yujh129/dsh-literature-agents/releases/latest) 直接下载预编译包 `dsh-literature-agents-1.0.2.tgz`。

让对话里的 agent 代装：

```text
plugin_manager install_bundle target="github:yujh129/dsh-literature-agents"
```

更新：桌面版在「插件」页点该插件的更新；命令行（`dsh web`）把版本号换成 `#v1.0.2` 重新 add：

```sh
dsh plugin --profile web add github:yujh129/dsh-literature-agents#v1.0.2
```

卸载（同时清掉 profile 的 `dependencies` 与 `dsh.profile.bundles` 条目）：

```sh
dsh plugin --profile web remove dsh-literature-agents
```

</details>

## 能力（10 个工具）

| 能力 | 工具 | 数据源 |
| --- | --- | --- |
| 论文检索 | `search_scholar_papers` | Crossref、OpenAlex、NCPSSD 题录，宿主网页搜索兜底 |
| 学人生平 | `get_scholar_biography` | Wikidata（属性级溯源）+ CBDB（本地库/在线深链）+ OpenAlex 著作 |
| 古籍检索 | `search_classic_texts` | 中文维基文库全文检索 |
| 古籍阅读 | `get_classic_text` | 中文维基文库页面正文 |
| 古籍翻译 | `translate_classic` | 先检索平行文本与旧注，再由翻译专家今译 / 英译 |
| 引文核验 | `verify_citation` | Crossref DOI、题名相似度 |
| 专家召唤 | `summon_literature_expert` | 11 位文史专家子代理 |
| 评审团 | `run_literature_panel` | 3 个并行评审团 |
| 并行侦察队 | `dispatch_literature_scouts` | 2–5 名检索侦察兵（古籍/论文/生平/线索）并行分派 |
| 专家名册 | `list_literature_experts` | 列出全部专家、领域与评审团 |

10 个工具全部只读（检索 + 子代理运行），因此都声明了 `isConcurrencySafe`，可以在一轮里并行调用。

## 专家与评审团

11 位专家分布在 5 个领域：

| 领域 | 专家 |
| --- | --- |
| 史学与人物 | 史学史专家 `historiographer`、学人行实考据专家 `biographer` |
| 文献考据 | 校勘学家 `textual-critic`、目录版本学家 `bibliographer`、训诂学家 `philologist` |
| 古籍翻译 | 古籍翻译家 `classics-translator`、注疏专家 `scholia-expert` |
| 文学研究 | 文学批评家 `literary-critic`、比较文学学者 `comparatist` |
| 数字人文与核验 | 数字人文研究者 `digital-humanist`、学术核验员 `citation-auditor` |

3 个评审团各自召集成员独立作答，再由主会话核验证据、去重、按严重级别汇总：

- 古籍考据评审团 `classics-research-panel`：目录 + 校勘 + 训诂 + 注疏
- 文学研究评审团 `literature-review-panel`：史学史 + 文学批评 + 比较文学 + 引用核验
- 古籍翻译审校团 `translation-review-panel`：译文 + 旧注 + 训诂 + 引用

## 并行侦察队

`dispatch_literature_scouts` 一次派出 2–5 名**检索侦察兵**——每个都是带检索型人格的独立子代理，只跑自己那份检索工具、只交回带来源的简报，不替你下结论：

| focus | 侦察兵 | 检索工具 |
| --- | --- | --- |
| `classics` | 古籍侦察兵 | `search_classic_texts` + `get_classic_text` |
| `papers` | 论文侦察兵 | `search_scholar_papers`（题录三源） |
| `biography` | 生平侦察兵 | `get_scholar_biography`（Wikidata + CBDB） |
| `clues` | 线索侦察兵 | `search_scholar_papers`（site: 线索 + 网页兜底） |

侦察兵真正并发运行（一次 `Promise.allSettled` 同时发起全部子代理）；单个失败不影响其余，返回里标注 `[侦察兵失败]` 与原因。汇总要求由主会话交叉核对来源、合并重复、标注「待确认」后统一交付。

## 使用示例

```text
帮我找几篇关于明清私家修史的论文，给出 DOI
《史记·项羽本纪》鸿门宴那段原文，帮我读一下并翻译成现代汉语
查一下陈寅恪的生平，给出可核验的来源
这条引文真实存在吗：「礼失求诸野」出自《汉书·艺文志》
```

典型链路：`search_classic_texts` → `get_classic_text` → `translate_classic`；证据不足时工具会明说「未检得」，而不是编一条出处。

## 输入区「古籍」开关与设置页「文献数据源」

输入框左侧工具行有一个按钮（槽位 `conversation.input.left`，详见 `client.js`）：

**「古籍」开关**（id `literature-toggle`，order 20）：

- **开（品牌色圆点）**：本对话可调用 9 个文献工具，系统提示中含专家引导段。
- **关（灰色圆点）**：在该会话的 Agent 上下文里 `tools.restrict({ deny })` 隐藏全部 10 个工具并移除引导段；其他对话不受影响。
- **默认开启**：新对话继承「开」；只有显式关过（写入 `false`）的会话才是关闭状态。
- 状态按 `SessionId` 存在 `~/.dsh/dsh-literature-agents/toggles.json`（`DSH_HOME` 优先），重启后仍在。
- 切换立即作用于该会话的 Agent；若某一轮正在生成，从下一模型步开始生效。
- 这是**用户专属**操作：不提供对应的 Agent 工具，模型无法自行开关。

**设置页「文献数据源」**（slot `settings.section`，id `literature-sources`，order 26，1.0.4 起从输入区齿轮迁入应用设置）：

- 打开 Web GUI 的 **设置 → 文献数据源**；页面分三张卡片：来源开关（NCPSSD 中文期刊题录、平台线索 site: 搜索、古籍全文平台入口、CBDB 本地库，iOS 式开关 + 开/关徽标）、CBDB 本地库（SQLite 路径）、NCPSSD 访问凭证（cookie）。
- CBDB SQLite 文件路径：指向 [CBDB 项目](https://projects.iq.harvard.edu/cbdb) 的 SQLite dump（自行下载，只读打开）；留空关闭。
- NCPSSD cookie（可选）：机构镜像需要登录时粘贴完整 Cookie 请求头。**只写不回显**——保存后宿主只返回 `{configured: true}`，「清除 cookie」发送空串覆盖；配置文件 `sources.json` 以 `0600` 权限存在 `~/.dsh/dsh-literature-agents/`。
- 改动保存后下一轮对话生效；`GET /plugins/dsh-literature-agents/sources` 读取（脱敏），`POST` 保存。

## 技能

`skills/literature-research/SKILL.md` 由第二条 Host 行（`@deepseek-ai/dsh-skill-filesystem`）挂载，内容为分层检索、事实纪律、生平考据、古籍阅读、翻译规范与引用核验清单。

`@deepseek-ai/dsh-skill-filesystem` 由 `@deepseek-ai/dsh-base` 提供（每个 profile 的第一个 bundle），插件不 import 它、也不声明 `peerDependencies`——声明会让 pnpm 在 profile 里再装一份旧版本，反而遮蔽宿主自带的那份。

## 配置

```yaml
- id: literature-agents
  name: dsh-literature-agents
  config:
    provider: spawn   # 子代理 provider；默认 spawn
    maxDepth: 1       # 召唤出的专家最多再委派一层；provider 不支持 depthLimit 时自动省略
```

`provider` 写错时不会静默失败：错误信息会列出宿主当前注册的 provider 名。DSH ≤ 0.2.1-rc.2 用 `ctx.subagents.list()` 枚举；0.2.1-rc.3 起该 API 被移除（升级指南 `subagent-service-methods`），插件改用 `ctx.subagents.getProvider(name)` 逐个探测 `spawn` / `fork`，找不到时交由宿主报出真实的缺 provider 错误。

## 兼容性

| DSH 版本 | 状态 |
| --- | --- |
| `0.2.1-rc.2` | 支持：activation 的任务选项走旧版嵌套 `request` |
| `0.2.1-rc.3` ~ `0.2.1` | 支持：activation spec 扁平化（升级指南 `subagent-activation-options`） |
| `0.2.2-rc.5`（当前桌面版） | ✅ 已在真实宿主上验证：工具注册、开关路由、门控、专家召唤、评审团、skill 挂载 |
| `0.3.x` | 声明支持（`<0.4.0-0`），未逐版验证 |
| `0.1.x` / `0.2.0` | 不支持 |

兼容性由包内顶层 `engines.dsh` 声明（`>=0.2.1-rc.2 <0.4.0-0`），市场与宿主都按这一条判断；插件不声明 `@deepseek-ai/dsh-*` 的 `peerDependencies`，以免 pnpm 复制一份宿主运行时。

## 开发自检

三个离线测试（不联网、不写用户状态、不装依赖；`dev/register-smoke.mjs` 用假 fetch 与迷你 CBDB SQLite 模拟全部外部源）：

```sh
npm test                 # 全部
npm run smoke:manifest   # package.json / cordis.patch.yml / locale / SKILL.md / README 是否满足市场与宿主约定
npm run smoke:host       # index.js：9 个工具的参数是合法 JSON Schema，开关 / sources 路由（含同源校验与 cookie 脱敏）、门控、三个工具的源接线
npm run smoke:client     # client.js：模块 id、槽位注册、开关状态机（含失败重试）、数据源面板（保存 / cookie 只写不回显）
```

`dev/` 不在 `files` 里，不会被发布出去。

## 数据源与网络

三个学术工具的中文数据面，由「数据源」面板控制（见上文），源适配器集中在 `sources.js`：

**题录（`search_scholar_papers`）**

- 基础源：Crossref、OpenAlex（中英文都查）。
- NCPSSD（国家哲学社会科学文献中心，[www.ncpssd.org](https://www.ncpssd.org)）：免登录的中文期刊题录检索，补 Crossref/OpenAlex 对中文刊的覆盖缺口。请求与响应均为公开网页接口的表单形式；对每秒频控做了 1.5s 节流与 10 分钟结果缓存；该站的 `robots.txt` 对 `/searchHandler/` 有 `Disallow`，故插件只在**用户主动发起检索**时调用一次、不批量抓取，面板可整体关闭。
- 期刊白名单打标：命中约 40 种史学 / 古典文献 / 文学 / 语言 / 哲学核心刊（《历史研究》《中国语文》《文史》等）时在条目后标注「核心刊白名单」。
- 平台线索（site: 搜索）：结果稀薄（<3 条）或策略要求网页线索时，给出 CNKI / 万方 / 维普 / NCPSSD 的 `site:` 检索式。CNKI、万方、维普的结果页均为 JS 渲染且有频控 / 签名 / 反爬（curl 412），**插件不做抓取，只给入口链接**。

**生平（`get_scholar_biography`）**

- 基础源：Wikidata（结构与标签）、维基百科 / 维基文库链接。
- CBDB：两路——①本地 SQLite（面板填路径，Harvard CBDB 项目 dump，只读打开，缺表缺列自动跳过）；②人名直链 `cbdb.fas.harvard.edu/cbdbapi/person.php?name=`（在线页无 JSON，仅作深链）。

**古籍（`search_classic_texts` / `get_classic_text`）**

- 主源：中文维基文库。
- 平台入口：识典古籍（`shidianguji.com/search/关键词`，免费免登录可读全文）、ctext、殆知阁。识典正文不在 SSR 且有风控，插件只给检索 / 书目深链，不抓正文。
- 已知不可达（作者本机实测）：zh.wikipedia.org、ctext.org、Semantic Scholar、Gutendex；这些源不参与主链路，只在输出中作为引用地址出现。

所有源的可选降级：宿主网页搜索服务仅作兜底与线索；Wikimedia 在共享 IP 上常见 `403 Too Many Reqs`，插件对 403/429 做三次退避重试，仍失败时如实降级并给出网页线索。

## 目录

| 文件 | 内容 |
| --- | --- |
| `index.js` | 工具、系统提示、专家 / 评审团运行逻辑、会话门控、开关与数据源路由、`literatureSkills` 服务 |
| `client.js` | Web 客户端：输入区「古籍」开关 +「数据源」设置面板 |
| `experts.js` | 专家与评审团数据（纯数据，便于增删） |
| `sources.js` | 数据源适配器（Crossref / OpenAlex / NCPSSD / Wikidata / Wikisource / CBDB / 平台入口与 site: 线索） |
| `skills/literature-research/SKILL.md` | 研究协议 |
| `cordis.patch.yml` | 两条 Host 行：插件本体 + 技能目录 |
| `locale/*.json`、`icon.svg` | 插件管理器显示元数据 |
| `dev/*-smoke.mjs` | 上述三个离线测试 |

## 收录到插件市场

已收录：[`data/plugins/yujh129__dsh-literature-agents.yml`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/data/plugins/yujh129__dsh-literature-agents.yml)。

目录来自 curated registry（[`awesome-dsh-plugin/awesome-dsh-plugin`](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)）。条目只是指路牌，**不含版本号**：版本与兼容范围由市场从本仓库的 `package.json`（`version`、`engines.dsh`）读取，默认分支与 tag 都会读。所以发新版只需推送提交（可加 tag），**不需要再提 PR**；只有改条目元数据（`description` / `category` / `icon` / `tarball`）时才需要改那一个 yml 并提 PR。截图放在本仓库的 `screenshots.json`，每天自动抓取。

## 更新日志

- **1.0.5** — 新增 `dispatch_literature_scouts` 并行侦察队：一次派出 2–5 名带检索型人格的子代理（古籍/论文/生平/线索四种 focus）真正并发检索，各自交回带来源标注的简报；单个失败不影响其余。引导文案与 `literature-research` 技能同步鼓励多源查询走并行分派，而不是主会话逐个串行调工具。工具总数 9 → 10。 — 「数据源」设置从输入区浮动面板迁入应用设置页（slot `settings.section`，id `literature-sources`）：设置 → 文献数据源；界面按设置页卡片风格重写（主题 token、iOS 式开关、开/关徽标、焦点环、窄面板自适应）。输入区只保留「古籍」开关。
- **1.0.3** — 中文数据面扩展：`search_scholar_papers` 接入 NCPSSD 免登录题录检索（节流 + 缓存 + 核心刊白名单打标）、`get_scholar_biography` 接入 CBDB（本地 SQLite 只读查询 + 人名在线深链）、`search_classic_texts` 增加识典古籍 / ctext 等全文平台入口；CNKI / 万方 / 维普因反爬与频控只给 site: 入口链接，不做抓取。新增输入区「数据源」设置面板（源开关、CBDB 路径、NCPSSD cookie 只写不回显，`sources.json` 以 0600 存储），`GET|POST …/sources` 路由带同源校验。
- **1.0.2** — 修复专家召唤 / 评审团在新内核上失效：`SubagentActivationSpec` 自 0.2.1-rc.3 起扁平化（任务选项直接挂在 spec 上，嵌套 `request` 已移除），本版改为扁平形状并保留 legacy `request` 镜像。已在 DSH 0.2.2-rc.5 真实宿主上验证。
- **1.0.1** — 对齐 0.2.2：用 `ctx.subagents.getProvider()` 探测替代已移除的 `list()`；市场标准 README；三套离线自检。

## 许可

[MIT](LICENSE) © 2026 yujh129

## English

`dsh-literature-agents` gives DeepSeek Harness a literature and classical-Chinese research kit: **10 tools** (scholarly paper search, scholar biographies from Wikidata, Chinese Wikisource full-text retrieval, grounded translation, citation verification, expert summoning, review panels, parallel retrieval scouts, expert roster), **11 specialist subagents** across 5 domains, **3 parallel review panels**, a bundled research-protocol skill, and a composer switch that gates the whole kit per conversation.

- **Install:** `dsh plugin --profile web add github:yujh129/dsh-literature-agents` (DSH >= 0.2.1-rc.2, declared via `engines.dsh`); a prebuilt `dsh-literature-agents-1.0.2.tgz` is attached to [GitHub Releases](https://github.com/yujh129/dsh-literature-agents/releases/latest).
- **Compatibility:** developed on 0.2.1-rc.2, aligned with 0.2.2-rc.5 — `SubagentActivationSpec` is flattened since 0.2.1-rc.3 (`parent`/`prompt`/`maxDepth` sit on the spec), with a legacy nested `request` mirror kept for 0.2.1-rc.2 hosts; the `ctx.subagents.list()` removal is handled by probing `ctx.subagents.getProvider()`. Declared range `>=0.2.1-rc.2 <0.4.0-0`.
- **Per-conversation switch:** the composer toggle registers at `conversation.input.left`, stores state per session in `~/.dsh/dsh-literature-agents/toggles.json`, and is on by default; disabling it hides all ten tools for that session only.
- **Honest sources:** every retrieval prints `数据源：…` with a check mark or a failure reason; nothing is fabricated when a source is down.
- **Tests:** `npm test` runs three offline smoke suites (`dev/manifest-smoke.mjs`, `dev/register-smoke.mjs`, `dev/client-smoke.mjs`).
- **License:** MIT.
