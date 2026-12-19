# AgenticOps usability audit

Walkthrough: project picker and empty project → project setup → task creation and dependencies → assignment → task inspector, results, updates and review → progress and forecasting → ongoing project management. Findings are based on the live local UI and its available actions, not user interviews.

| Area | What a user would ask | What would answer it in the app | Status |
| --- | --- | --- | --- |
| Getting started | Where do I add a project? Why aren't my GitHub or Hermes Desktop projects listed? | Label the picker Project, put Add project beside it, and distinguish an empty board from starting with a GitHub repo. | Shipped |
| Repo setup | Where do I paste a repo? Will it change my repo, import issues, or start an agent? | Accept a GitHub link or `owner/repo` and explain exactly what setup does before submit. | Shipped; no issue sync or public writes |
| Repo setup | Why can't it open my private repo? Can I use a repo already on this PC instead of downloading it again? | Paste an existing checkout path, or use Check GitHub access before downloading. Sign-in remains with Git’s credential helper. | Addressed |
| Projects | Where did my project go after adding or reloading? | Automatically select it, remember the selection, and make Refresh update the project list. | Shipped |
| Project management | How do I rename/archive a project, edit the goal, or change its repo? | Project settings handles these actions with archive confirmation. Goal edits are a local AgenticOps display setting. | Addressed |
| First task | What should I write? Is this a plan or will someone start working? | The empty board points to New task, the brief shows an example, and new cards start unassigned. | Addressed |
| Workspace | What is Scratch? What is a worktree? Where do the files go? | Choose Written result or Code changes. The inspector shows recorded path and branch; result links appear when the handoff lists a GitHub PR. | Addressed |
| Dependencies | What does Wait for mean, and which task is holding this one up? | The form explains prerequisites; open linked prerequisites directly from the task. | Addressed |
| Assignment | Which agent should I pick? Is it installed? Will clicking Assign start it? | Select from installed workers, with roles for known profiles and a dispatch warning. | Addressed |
| Work tracking | Is the agent really running, waiting, or stuck? Where are the results? | Status, update age, next step, blocker, and latest result appear before worker logs. | Addressed |
| Task changes | How do I edit, cancel, move, reassign, or unblock a task? Why can't I drag it? | State-aware controls cover edit, assign/unassign, block, resume, and archive. Columns reflect Hermes state rather than arbitrary drag-and-drop. No force-stopping workers from this UI. | Addressed within native guardrails |
| Review | When can I approve or request changes? Does approval merge code? | Explain eligible decisions, missing reviewer/implementer cases, and that approval does not merge. Link PRs explicitly named in results. | Addressed |
| Updates | Does posting an update change the instructions for an agent that's already running? | Label entries as task notes and explain that they do not interrupt active runs. | Addressed |
| Forecast | Is the percentage time spent? Why is there no date, and does review count? | Use Tasks completed, explain the review exclusion, and show a reason instead of an unsupported finish date. | Addressed |
| Larger boards | How do I find my task, filter work, or navigate on a phone? | Search tasks, filter by status, and stack the board vertically at mobile widths. | Addressed |
| Recovery | Why isn't the board updating? What should I do next? | Show connection guidance and an explicit retry, and keep task and repository errors where the action happened. | Addressed |
