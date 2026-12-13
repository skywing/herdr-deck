const uuid = 'dev.skywing.herdr'
const pages = [
  [
    'Control',
    'claude codex blocked done sidebar right down zoom tab close newclaude newcodex shell',
  ],
  [
    'Automation',
    'newclaude newcodex resumeclaude resumecodex picker review fix tests refactor explain run dev status',
  ],
  [
    'Monitor',
    'claude5 claude7 codex5 codex7 refresh ct xt context cost history working blocked done',
  ],
  [
    'Local AI',
    'mlserver mlspeed mlmem mlcache mlreq mldeep mlflash mlqwen mlloaded mlweb mlin mlout mltoday',
  ],
].map(([name, s]) => ({ name, keys: s.split(' ') }))
const knobs = ['panes', 'tabs', 'spaces']
const prompts = {
  review:
    'Review the uncommitted changes. Report correctness and regression risks with file references. Do not edit files.',
  fix: 'Investigate the current error, apply a minimal fix and verify it. Ask for the error if it is unclear.',
  tests: 'Write focused tests for recent changes and run them. Summarize the results.',
  refactor: 'Refactor recent changes for clarity without changing behavior. Run relevant tests.',
  explain: 'Explain the current code or error and suggest the next step. Do not edit files.',
}
const commands = {
  run: ['npm', 'test'],
  dev: ['npm', 'run', 'dev'],
  status: ['git', 'status'],
  diff: ['git', 'diff'],
}
const colors = {
  a: '#ff9b70',
  b: '#68caff',
  g: '#62e4ae',
  y: '#ffcc69',
  r: '#ff7280',
  p: '#c7a1ff',
  w: '#d8e4f4',
}
const items = {}
for (const line of `claude Claude Gauge a
codex Codex Gauge b
blocked Waiting BellRing y
done Done CircleCheck g
sidebar Sidebar PanelLeft
right Split_right Columns2
down Split_down Rows2
zoom Zoom Maximize
tab New_tab SquarePlus
close Close_pane CircleX r
newclaude +_Claude Sparkles a
newcodex +_Codex SquareTerminal b
shell Terminal Terminal
git Git_view GitBranch
resumeclaude Resume_CC History a
resumecodex Resume_CX History b
picker Agents UsersRound
review Review ScanSearch p
fix Fix_bugs Bug p
tests Write_tests FlaskConical p
refactor Refactor Braces p
explain Explain MessageCircleQuestionMark p
run Run_tests Play g
dev Start_dev Rocket g
status Git_status GitBranch
diff Git_diff FileDiff
claude5 CC_·_5h Gauge a
claude7 CC_·_7d Gauge a
codex5 CX_·_5h Gauge b
codex7 CX_·_7d Gauge b
refresh Refresh RefreshCw
ct CC_today ChartColumn a
xt CX_today ChartColumn b
context Context PieChart
cost Est._cost Coins
history History ChartNoAxesCombined
working Working Loader g
idle Idle Moon
panes Panes PanelsTopLeft
tabs Tabs AppWindow
spaces Spaces Layers
mlserver oMLX Server g
mlspeed Speed Zap b
mlmem Model_RAM MemoryStick p
mlcache Cache Database g
mlreq Requests Activity y
mldeep DeepSeek Waves b
mlflash Qwen_Flash Sparkles p
mlqwen Qwen_35B Cpu p
mlloaded Loaded Layers g
mlweb Dashboard ExternalLink
mlin Input ArrowDownToLine b
mlout Output ArrowUpFromLine a
mltoday Total ChartColumn g
prev Previous ChevronLeft
next Next ChevronRight`.split('\n')) {
  const [id, name, icon, color = 'w'] = line.split(' ')
  items[id] = { name: name.replaceAll('_', ' '), icon, color: colors[color] }
}
module.exports = { uuid, pages, knobs, items, prompts, commands, colors }
