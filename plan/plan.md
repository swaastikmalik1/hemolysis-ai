# Save HemoGuard AI / ReCollect AI to GitHub

This request does not change the app. The current code (Model A: ReCollect AI hospital quality tool; Model B and the other pages unchanged) is saved to a GitHub repository from the user's own Emergent account.

## Who it's for
The project owner, who wants the code in a GitHub repository to share or submit.

## Core features and experience
- The current app code is pushed to a private GitHub repository on the `main` branch.
- Secrets and the database connection string are not included in the push.

## User flow
1. In the chat prompt box, click **+** and choose **Save to GitHub**.
2. If GitHub is not connected yet, click **Connect GitHub** and approve Emergent.
3. Choose the owner account, enter a repository name, and click **Create and link repo**.
4. To get the link, choose **⋮** and then **Open on GitHub**, and copy the address.
5. Later updates: click **Save again**.

## UI/UX feel
No app changes.

## Implementation phases
1. **Phase 1 (now):** the user saves to GitHub from the chat; the code itself is not changed.
2. **Phase 2:** optionally, continue the paused code review of the app.
3. **Phase 3:** optionally, add the backlog items (department-to-ward drill-down, ward chart, tracking in the PDF).

## Assumptions
- The agent cannot push to GitHub or create the link itself; only the account owner can.
- Save to GitHub requires a paid plan (Standard or above).
- After cloning, the keys must be added to a `.env` file in the `backend` folder.
- The paused code review is not run unless the user asks again.
