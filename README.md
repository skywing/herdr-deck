# Herdr Deck for Ulanzi D200X

Control [Herdr Desktop](https://github.com/herdrdev/herdr-app) on macOS with three physical knobs. Turn the left dial to move between panes, the middle dial to switch tabs, and the right dial to change spaces. The same controls work on every page.

When a coding agent needs input, press **Waiting** to bring its terminal into view. The key moves focus without answering the prompt. **Done** takes you to finished work. You can check Claude and Codex allowances or inspect a local oMLX server without leaving your editor.

## Page previews

| 1 · Control | 2 · Automation |
| :---: | :---: |
| [![Control with usage gauges, agent counts and pane controls](docs/control.png)](docs/control.png) | [![Automation with coding prompts, tests and Git commands](docs/automation.png)](docs/automation.png) |
| **3 · Monitor** | **4 · Local AI** |
| [![Monitor with Claude and Codex limits, token totals and agent counts](docs/monitor.png)](docs/monitor.png) | [![Local AI with oMLX performance, loaded models and daily tokens](docs/local-ai.png)](docs/local-ai.png) |

*Select a screenshot to open it at full size. The simulator uses sample readings. On the deck, Ulanzi Studio supplies the wide CPU, RAM and GPU display.*

**Project status** — Community project for the D200X and Herdr App + Core. The build, simulated Studio events and local metrics have been tested. Physical key behavior, display modes and page switching still need confirmation across hardware and Studio versions. This plugin uses the desktop app CLI. Herdr TUI shortcuts are separate.

[Full key map and metrics](docs/guide.md) · [Try the simulator](#try-the-simulator) · [Install](#install-on-macos) · [Remove](#remove)

## Four pages, three knobs

| Page | What you can do |
| --- | --- |
| **Control** | Jump to waiting or finished agents, split or zoom panes, toggle the sidebar and start Claude Code or Codex. |
| **Automation** | Send an editable prompt to an idle agent, run project tests, start a dev server or check Git status. |
| **Monitor** | See remaining allowances, reset timers, daily tokens, seven-day history and agent counts. |
| **Local AI** | Check oMLX model memory, queue depth, average generation speed and today's tokens. Model keys are read-only. |

| Knob | Turn left or right | Press |
| --- | --- | --- |
| Left · Panes | Cycle terminal panes in Herdr's list order | Zoom or restore |
| Center · Tabs | Previous or next tab | New tab |
| Right · Spaces | Previous or next space | Open the universal picker |

Each page has 13 assigned action keys. Use the two small buttons for previous and next page. Studio controls page wrapping.

## Try the simulator

Download or clone this repository. From the project directory, use Node.js 22.12+ and npm to build the plugin and open the interactive preview.

```sh
npm ci
npm run build
npm test
open ./herdr-deck.html
```

Click keys to preview actions. Scroll over a dial to turn it or press its center. The simulator uses sample data. These steps leave Studio profiles and Claude settings untouched.

## Install on macOS

You need a D200X already configured in Ulanzi Studio, the Herdr desktop app, and [Herdr Core](https://github.com/herdrdev/herdr-core). Claude Code, Codex CLI and oMLX are optional. The installer expects **one distinct D200X** in Studio's local profiles. The plugin manifest targets macOS 13+ and Studio 3.0.1+. Check that the desktop CLIs are available in the paths the plugin uses.

```sh
~/.local/bin/herdr-app --version
~/.local/bin/hc --version
```

1. Complete the build above. Open Herdr Desktop and quit Ulanzi Studio completely.
2. From the project directory, run **one** of the following commands.

   | Command | Changes |
   | --- | --- |
   | `node install.js` | Add the plugin and a separate **Herdr D200X** profile. |
   | `node install.js --claude` | Also back up existing `~/.claude/settings.json` and add the Claude Code status line. Requires that file to exist with no custom status line. |

3. Reopen Studio, select **Herdr D200X**, and keep Herdr Desktop open. Try **Sidebar**, turn each knob one step and test zoom in a disposable tab.
4. If you enabled the Claude status line, start a new Claude Code session and wait for a response. Eligible accounts supply the usage windows.

The installer refuses to overwrite the plugin or profile. The optional Claude step runs **after** both are installed. If it fails, check Studio before retrying. The status line uses the Node executable that ran the installer. If you later remove that Node version, update the command path in Claude settings.

> [!WARNING]
> The deck can act on the selected Herdr window while another app is frontmost. **Close pane** ends its terminal after two presses on the same pane within three seconds. Automation prompts submit immediately and may change files. Review the command keys before using them in a project.

## Data and permissions

| Integration | What the plugin accesses |
| --- | --- |
| Herdr | Runs `herdr-app` for navigation and `hc` for terminal metadata and conditional prompt submission. |
| Claude Code | Reads local project logs. The optional status line saves numeric usage snapshots under `~/.config/herdr-deck/`. |
| Codex | Reads local session logs and asks the signed-in Codex CLI for account limits. The CLI may contact its provider. |
| oMLX | Reads the port and main API key from `~/.omlx/settings.json` while Local AI is active. The key goes only to two local GET endpoints on `127.0.0.1`. Studio and exported profiles never receive it. |

Local token counts can differ from billed usage. Codex context is estimated by working folder. Cost is blank until you configure model rates. See the [guide](docs/guide.md) for data sources, refresh intervals, customization and limitations.

## Troubleshooting

- **No profile or no response** — Restart Studio fully and check that `~/.local/bin/herdr-app status` can see the open Herdr window.
- **Clock instead of system readings** — Select the wide window in Studio and choose **CPU + RAM + GPU** in Window Preview on the affected page.
- **A dash on a usage key** — Check the provider login and recent activity. A dash can mean unavailable or stale data.
- **oMLX says Key or Offline** — Check the local server and its authentication settings. Keep the main key out of Studio and issue reports.

## Remove

If enabled, remove only the Herdr Deck `statusLine` entry from `~/.claude/settings.json` before removing the plugin. Preserve unrelated settings. Switch to another Studio profile and quit Studio. In Finder, open `~/Library/Application Support/Ulanzi/UlanziDeck/` and move the following two folders to the Trash.

- `Plugins/dev.skywing.herdr.ulanziPlugin`
- `ProfilesV2/8a757f24-1157-40a2-8279-6c2587779b62.ulanziProfile`

Keep any custom rates you want from `~/.config/herdr-deck/` before removing the optional local snapshots.

## Development

Start with [the action catalog](src/catalog.js), [Herdr commands](src/control.js), [Studio event handling](src/main.js), [usage aggregation](src/usage.js) and [oMLX requests](src/omlx.js). Run `npm run build` before `npm test`. To regenerate the four simulator screenshots, run `npx playwright-core install chromium` once, then `npm run artwork` after building. The files under `dist/` and the standalone HTML simulator are generated locally.

The optional `node smoke.js` check runs the installed plugin in Studio's bundled Node runtime against a temporary loopback simulator. It reads real Herdr, Codex and oMLX metrics. The automated build uses fixtures instead. The two `update-*.js` scripts are migrations for older local profiles and are unnecessary for new installations.

For a hardware report, include your macOS, Studio and Herdr versions, the affected page, and the expected and observed behavior. Redact API keys, terminal content and personal paths.

## License

Herdr Deck is available under the [MIT License](LICENSE).

Icons come from [Lucide](docs/Lucide-LICENSE.txt). The plugin build includes the Lucide and ws license notices.
