# AgenticOps Mission Control

An early Hermes-native project operations cockpit. Hermes Kanban is the source of truth for boards, tasks, dependencies and worker history. This first slice shows project scope, work by stage, task details and notes, and a cautious completion forecast. Operators can create unassigned tasks, add updates, and assign ready or dependent work to installed Hermes profiles.

## Run the local preview

Install Node.js 18+, Git, and [Hermes Agent](https://hermes-agent.nousresearch.com/docs); make sure `hermes` is on PATH. If you don't already have the preview checkout:

```bash
git clone https://github.com/grimspyder/AgenticOps.git
cd AgenticOps
```

From the repository root (no `npm install` required):

```bash
node mission-control/server.mjs
```

Open http://127.0.0.1:3033. Use `PORT` to change the port or `AGENTICOPS_HERMES` to select the Hermes executable. The server is restricted to loopback, has no remote authentication, and must not be exposed via a proxy or public network. Assignment can trigger actual agent work. New tasks are unassigned by default.

The app reads the default Hermes profile's Kanban boards. The roster shows board task assignments, **not verified live agent presence**. It refreshes every 30 seconds while visible. Task details show recorded run history, heartbeat, latest handoff, and an on-demand worker log refreshed every 15 seconds while open. Logs can contain private information. The native Hermes dispatcher controls execution and must be configured separately.

### First task

1. Select an existing project or click **Add project**. Start with an **Empty project**, or select **GitHub repository** and paste a GitHub URL or `owner/repo`. GitHub setup downloads a local copy and configures the project for Git worktrees; it does not import issues or write to GitHub. Private repositories require existing non-interactive Git access. Checkouts live under `~/.agenticops/repositories` unless you set `AGENTICOPS_REPOS_DIR`.
2. Click **New task**. Use scratch for work that only needs a written result. GitHub projects are already set up for worktrees; for a project you created without GitHub, you can point it at an existing checkout as shown below. Leave the task unassigned if you only want to plan it.
3. Open the task to assign a worker, inspect evidence, or make a review decision. Check `hermes profile list` for installed profiles. The preview roster uses `default`, `codewright`, `scout`, and `validator`.

### Workspaces and dependencies

New tasks can use a temporary scratch workspace or an isolated Git worktree. For worktrees, configure the board once (Git must be on PATH):

```bash
hermes kanban boards set-default-workdir agenticops 'C:/GitHub Repos/AgenticOps'
```

Use an absolute path to the root of an existing Git checkout. Hermes creates a separate checkout and branch when the worker runs; it does not merge the changes. Use scratch when you only need a written result. Choose **Wait for** in the task form to prevent a task from dispatching until another task on the same board finishes.

### Review work

Open a task to see the review controls available for its current state. On a ready, unassigned task, **Queue human review** records verification evidence and moves it into review without starting a worker. On eligible ready work assigned to an implementer, **Send to Validator** hands it off to the installed Validator profile; Hermes can dispatch that review immediately.

For a task waiting in review, **Approve & deliver** requires a decision note and retains the previous handoff. **Request changes** records the reason and restores the original implementer when Hermes has that provenance. If an assigned review has no known implementer, the app does not offer to return it automatically. The app never force-closes an active worker’s claim.

## Find and manage work

- Use **Project settings** to rename a project, edit its displayed goal, connect a GitHub repo or a checkout already on this PC, or archive the project. An edited goal is local to AgenticOps; the board name and workspace are saved in Hermes. Archiving keeps the Hermes board recoverable and does not delete repositories.
- Use **Check GitHub access** to see whether this PC can read a repo before importing it. If a private repo fails, verify the URL and sign in with Git’s local credential helper. The app does not handle passwords or GitHub tokens.
- Search tasks or filter by status without changing the project totals. On phones, the board stacks the columns vertically.
- Open a task for its next action, reason for a block, prerequisites, result, and available controls. For eligible tasks, you can edit the brief, change or clear the worker, block, resume, or archive. Active runs cannot be force-stopped or reassigned from this dashboard. Hermes can move repeatedly blocked tasks to triage for coordinator attention.
- Task notes are saved to the card but are not live commands. A GitHub pull request link appears when the result includes one. Approving board work does not merge or deploy the code.

## Estimates

**Estimated finish** is a slower-to-faster throughput scenario for the remaining tasks, not a deadline or statistical confidence interval. It requires at least five deliveries across two of four rolling weeks, including one in the past seven days. It assumes similar task sizes, pace, and no further scope additions. The estimate pauses for blocked work, stalled delivery, or when recent additions match or exceed deliveries on a board with at least two weeks of task history. It cannot predict a finish before scheduled work becomes eligible.

**Delivery vs. new scope** compares task creation and completion over the last 28 days. Review is not delivery. The comparison is reconstructed from cards still on the board; archived and deleted cards are excluded, and reopened cards can lose their earlier completion. It is not an immutable scope-change ledger.

## Test

```bash
node --test mission-control/*.test.mjs
```

## Current limitations

Early preview: no authentication, external access, imported OpenClaw data, or native project editing yet. Existing historical data is not migrated or deleted. The older OpenClaw implementation is available in git history.

The previously tracked SQLite database is removed from the current tree but remains accessible in public git history. Treat its contents as exposed; coordinate a separate history cleanup if appropriate.

## UX research

[Linear project graph](https://linear.app/docs/project-graph) informed the delivery and scope comparison. [The Kanban Guide](https://kanbanguides.org/the-kanban-guide/2025.5/pdf/kanban-guide.v2025.5.en.pdf) informed the use of actual completed-task counts per time period. [Linear updates](https://linear.app/docs/initiative-and-project-updates) informed brief/status context. [NN/g system status](https://www.nngroup.com/articles/visibility-system-status/) and [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) informed the overview, sync indication and task inspector.
