# Herdr Deck reference

## Key map

| Page | Top row | Middle row | Bottom row |
|---|---|---|---|
| Control | Claude left, Codex left, Waiting, Done, Sidebar | Split right, Split down, Zoom, New tab, Close pane | New Claude, New Codex, Terminal |
| Automation | New Claude, New Codex, Resume Claude, Resume Codex, Picker | Review, Fix bugs, Write tests, Refactor, Explain | Run tests, Start dev, Git status |
| Monitor | Claude 5h and 7d, Codex primary and weekly, Refresh | Claude tokens, Codex tokens, Context, Estimated cost, History | Working, Waiting, Done |
| Local AI | oMLX status, generation speed, model RAM, prompt cache, requests | DeepSeek Flash, Qwen Flash, Qwen4 35B, loaded models, dashboard | Input, output, total tokens today |

Each page has 13 action keys. The wide lower-right display uses Studio’s CPU, RAM and GPU monitor. If the clock returns, select that window in Studio and choose CPU + RAM + GPU under Window Preview on the affected page. Press a usage key for both reset timers. History shows seven days of combined token totals in a Studio toast. Waiting cycles through blocked agents without approving anything. The agent counters use terminals exposed in Herdr App, excluding hidden workers. Pane cycling skips nonterminal panels.

**Close ends a terminal.** Two separate presses within three seconds must target the same focused pane. Do the first hardware check on an empty disposable tab. Verify the sidebar, turn each knob one step each way, then try zoom. Check both page buttons before using automation.

## Local AI

While this page is active, the plugin reads oMLX stats every 3.5 seconds and today's usage about every 30 seconds. Press oMLX to refresh both. Tap any metric for detail or Dashboard to open the local admin UI. Model keys report load state and requests only. The integration never starts inference, changes settings or loads or unloads models.

The plugin reads the port and main API key from ~/.omlx/settings.json at runtime. Only loopback GET requests to /admin/api/stats and /admin/api/usage?range=today carry the key. It is never passed to Studio or the browser. Keep the main key private. The dashboard uses its own browser login.

Speed is the session generation average. RAM is model memory in GiB. Cache shows the server's session cache efficiency. Today's totals use oMLX usage history and its timezone. A dash means data is unavailable. Key means authentication failed, Offline means the server is unreachable, and Setup means the local configuration could not be read. Check the oMLX app before refreshing.

## Automation

Select a prompt or command key in Studio to edit its settings. Prompt keys submit immediately to the focused idle Claude or Codex via Core. Fix, Write tests and Refactor may change files. Command keys run trusted programs in a new pane in the current project. Defaults are `npm test`, `npm run dev`, `git status`, and `git diff`. To customize a key, enter an argument array such as `["pnpm","test"]` and save. Select a command appropriate for the project before running it.

## Data and accuracy

- The desktop CLI handles navigation. Core handles conditional sends. No Herdr TUI prefix is involved.
- The Claude status line writes numeric snapshots to ~/.config/herdr-deck. It requires an eligible signed-in session. Missing or stale windows show a dash. [Claude status line fields](https://code.claude.com/docs/en/statusline)
- The signed-in Codex CLI reads account limits through [Codex App Server](https://developers.openai.com/codex/app-server/). The display assumes 5-hour and weekly windows. A recent local usage event can supply a fallback. Counts refresh about every 3.5 seconds, local totals every minute and Codex limits every three minutes while active.
- Local totals cover the Mac's Claude project and Codex session logs, including cache reads and writes, by calendar day. They may differ from billed usage. The plugin scans JSONL locally and does not export prompts. Claude context uses the terminal-specific status line snapshot. Codex estimates context from the most recent local turn in the focused folder. Sessions sharing a folder may be ambiguous.
- Cost remains blank until all recorded models have rates in ~/.config/herdr-deck/rates.json. Use a JSON object mapping each exact model ID to four USD prices per million tokens in input, output, cached read, cache write order. This is an estimate and excludes special pricing. No subscription price is inferred.
- The browser prototype herdr-deck.html uses sample values and sends no commands.
