# AgenticOps usability audit

Walkthrough: project picker and empty project → project setup → task creation and dependencies → assignment → task inspector, results, updates and review → progress and forecasting → ongoing project management. Findings are based on the live local UI and its available actions, not user interviews.

| Area | What a user would ask | What would answer it in the app | Status |
| --- | --- | --- | --- |
| Getting started | Where do I add a project? Why aren't my GitHub or Hermes Desktop projects listed? | Label the picker Project, put Add project beside it, and distinguish an empty board from starting with a GitHub repo. | Shipped |
| Repo setup | Where do I paste a repo? Will it change my repo, import issues, or start an agent? | Accept a GitHub link or `owner/repo` and explain exactly what setup does before submit. | Shipped; no issue sync or public writes |
| Repo setup | Why can't it open my private repo? Can I use a repo already on this PC instead of downloading it again? | Show prerequisites and errors; add a local-checkout option and a guided private access check. | Prerequisite/error shipped; local picker and access check open |
| Projects | Where did my project go after adding or reloading? | Automatically select it, remember the selection, and make Refresh update the project list. | Shipped |
| Project management | How do I rename/archive a project, edit the goal, or change its repo? | Add a project settings menu with a clearly labeled archive action and separate repo management. | Open |
| First task | What should I write? Is this a plan or will someone start working? | Give an example with an outcome and acceptance check; make the unassigned starting state and first-task action clear. | Basic prompt shipped; stronger onboarding open |
| Workspace | What is Scratch? What is a worktree? Where do the files go? | Lead with 'Written result' vs 'Code changes'; explain retention and link to the branch or result from the card. | Hints exist; result links and plain labels open |
| Dependencies | What does Wait for mean, and which task is holding this one up? | Explain the ordering in the form and make prerequisites clickable from the inspector. | Prerequisite display exists; navigation open |
| Assignment | Which agent should I pick? Is it installed? Will clicking Assign start it? | Put roles and availability in the picker; make the start consequence explicit. | Start warning and roster exist; in-picker guidance open |
| Work tracking | Is the agent really running, waiting, or stuck? Where are the results? | Put current status, last update, next action, and result at the top; keep raw logs secondary. | Status/handoff/log exist; clearer hierarchy and recovery open |
| Task changes | How do I edit, cancel, move, reassign, or unblock a task? Why can't I drag it? | Provide supported actions by state; show why an action isn't available rather than implying every move is allowed. | Open; columns are not drag-and-drop |
| Review | When can I approve or request changes? Does approval merge code? | Explain eligibility and separate board approval from a GitHub merge. | Actions exist; disabled-state guidance and PR context open |
| Updates | Does posting an update change the instructions for an agent that's already running? | Label posts as task notes and distinguish them from an instruction or intervention. | Open |
| Forecast | Is the percentage time spent? Why is there no date, and does review count? | Explain task-count progress and show the reason for withholding dates. Make clear this is not deployment tracking. | Core logic and explanations exist; simpler copy open |
| Larger boards | How do I find my task, filter work, or navigate on a phone? | Add search, filters, and a compact phone view; keep project selection and Add project visible. | Header layout shipped; search, filters, compact lanes open |
| Recovery | Why isn't the board updating? What should I do next? | Keep errors visible near the relevant action and show which service needs attention and how to retry. | Basic stale/error status exists; tailored recovery open |
