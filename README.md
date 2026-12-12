# Flightdeck UI

A shared dashboard for Laravel workflows and queued jobs.

Flightdeck aims to help operators find a failed run, understand its history, and decide whether to retry it. One browser UI will work with separate Rust, Go and PHP drivers over HTTP.

## Current status

The first draft defines how the dashboard discovers a driver's features. The UI and runtime integrations are still in development.

## Driver contract

See [the OpenAPI draft](openapi.json). Mount the API relative to the dashboard so the host application can handle access. Drivers should use opaque string IDs, expose only authorized data and omit raw payloads by default.

The dashboard hides unsupported features. For actions such as retry, the driver must also check the individual run, operator permission and current state at execution time. Retrying a job, continuing a failed workflow and starting a new run have different effects.

## First milestone

- Render workflow and job lists from a mock API.
- Show steps, attempts and failure details for a selected run.
- Confirm retries and display the result, including stale state and permission errors.
- Exercise the same views against the [Rust driver](https://github.com/bmckay959/flightdeck-rust).
