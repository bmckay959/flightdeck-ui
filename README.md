# Flightdeck UI

A shared dashboard for Laravel workflows and background jobs. Inspect execution volume, find failed runs, review step attempts, and confirm a retry without leaving the dashboard.

## Run locally

Use Node 22.12 or a newer supported LTS release.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Development uses generated data in the current tab. Try **Failures**, open an execution, and choose **Retry**. Confirming moves the execution to running and preserves previous attempts. The mock does not execute work or simulate completion. Refreshing the browser resets its data.

Use the refresh icon to reload immediately. The arrow beside it switches from **Manual only** to polling every 3 seconds, 15 seconds, 1 minute or 5 minutes. Polling includes open drawers, pauses in hidden tabs and refreshes when you return. Reloading the page restores manual mode. Polling reads demo data without advancing jobs.

Open **Workflows** and select any run to open a wide detail drawer. Close it with Escape to return to the same position in the filtered list. The timeline selects the active step, or the last step of a completed run. Select a previous step for attempt history or a planned step to see what it will do. The dashboard can only show future steps that a driver knows about.

For a standalone preview, run `npm run demo` and open `Flightdeck.html` directly in a browser. Regenerate that file after editing. It contains the mock driver and needs no server.

## Connect a driver

`npm run build` checks TypeScript and writes a production bundle to `dist/`. Serve the contents at a directory URL ending in a slash, for example `/flightdeck/`. The browser calls `./api/v1/` on the same origin relative to that URL. Production excludes demo data and requires a host driver. The [Rust driver](https://github.com/bmckay959/flightdeck-rust) currently has capability discovery types only.

The [OpenAPI draft](openapi.json) defines the shared HTTP surface. Drivers should return only resources the operator can view, with opaque identifiers and sanitized failure messages. The host owns authentication, request forgery protection and authorization. A driver must atomically check permission, failed state and the submitted revision before retrying. Reject stale requests with 409. Only advertise retries when they can safely continue the workflow or requeue the job.

## Verify changes

Run `npm test` for mock and contract checks, then `npm run build`. In the demo, check that time ranges update the charts and list, searches reset pagination, and cancelling a retry keeps the original attempts. Verify both themes on narrow and wide screens.

## Parallel steps

Choose **Workflows → FulfillShipment** and click **Advance demo**. The first step releases three independent steps. Each click then completes one branch. The join stays pending until all three succeed. **ProcessOrder** opens partway through a split. **SyncInventory** shows a failed branch with retry history.

Use **Graph** to inspect dependencies and **Timeline** for execution order. The two views share the selected step. An operator can follow prerequisite links in either direction. Graphs require a unique step ID and explicit `depends_on` list for each step, including an empty list for roots. Missing or invalid graphs fall back to Timeline. The simulation control is only available with the mock driver.

**PublishRelease** combines nested forks, independent joins, a failed child and a waiting batch. Use **Fit graph** to see the entire run and zoom in to inspect individual nodes. Timeline indents each group and counts a branch as complete only once its nested work is finished.

1. Inspect **Accessibility checks**. Screen reader checks succeeded, Keyboard navigation failed and Color contrast checks are running.
2. Retry **Keyboard navigation** and advance the demo. All three children must succeed before **Review accessibility** can run. The web package waits for that review and the browser and visual checks.
3. The API package independently waits for unit, integration and contract tests. Deployment also needs the license review. Open **Review licenses → View job batch** and advance the remaining job before or after packaging.
4. Advance deployment and notification to finish the release. Reload the demo to reset all examples.

## Recovery and job batches

- On **SyncInventory**, select **Check prices → Retry step**. Confirm to add a new attempt for that step alone. A driver needs both the optional `step_retry` capability and explicit permission on that step. Workflow retry remains a separate operation.
- Open **Batches** or follow **OnboardCustomer → Provision workspace → View job batch**. Filter by outcome, inspect a member job or choose **Retry failed jobs**. This action covers every failed job in the batch, including other pages. Advance both retried jobs in the demo to release the waiting workflow.
- A host driver must implement the actions it advertises. It should reject stale revisions, check permissions and keep successful results intact. Batch revisions must change after individual member retries too.
