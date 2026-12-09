# Agent guidance

## Documentation maintenance

**Important**: After completing any new development or changes, update this AGENTS.md file with:

- New architectural decisions or patterns introduced
- Changes to project structure or conventions
- New dependencies or tools and how to use them
- Common pitfalls or gotchas discovered
- Any setup steps or commands that differ from the documented workflow

This ensures future AI agents and developers have accurate, up-to-date guidance.

## Project structure

- This is a Bun monorepo with three workspaces:
  - `packages/backend`: Hono API server (runs on port 3000)
  - `packages/frontend`: React app with React Router (runs on port 5173)
  - `packages/shared`: Zod schemas, constants, and validation helpers for the task API, used by both the backend and the frontend (no server process)
- All workspaces are managed from the repository root using Bun's workspace features.

## Runtime and dependencies

- Bun is not installed on the host. Run Bun commands through Docker Compose; do not install or rely on a host Bun installation.
- The Compose development environment uses separate `backend` and `frontend` services with a shared Bun image/workspace. `dev-init` runs `bun install` once before either service starts; dependencies persist in Docker volumes.
- Run backend/root one-off commands with `docker compose run --rm backend <command>` and frontend commands with `docker compose run --rm frontend <command>`. Run `docker compose build` first if the development image has not been built.
- After changing a package manifest (`package.json`), update dependencies and `bun.lock` with `docker compose run --rm dev-init`. Do not edit the lockfile by hand.
- Dependencies are managed with Docker volumes (`node_modules`, `backend_node_modules`, `frontend_node_modules`, `shared_node_modules`) to persist across container restarts. Bun's isolated linker creates a `node_modules` directory in every workspace, so a new workspace needs its own volume in `x-app-common` (otherwise Bun writes it to the host bind mount) and a `COPY packages/<name>/package.json` line in the `Dockerfile`.

## Available scripts

Run these scripts from the repository root with `docker compose run --rm backend bun run <script>`:

- `dev`: Start both workspaces in parallel (Compose starts the backend and frontend as separate services)
- `build`: Build both workspaces for production
- `typecheck`: Run TypeScript type checking for all workspaces
- `lint`: Run Biome linter
- `format`: Format all files with Biome
- `check`: Run Biome checks and TypeScript checks for both workspaces (shows all errors from both tools)
- The root `prepare` script installs Husky hooks. On commit, lint-staged runs `biome check --write` for staged JS/TS, CSS, and JSON files. Run Git commits from the Dev Container so Bun and project dependencies are available to the hook.

## Code quality

- Biome is configured at the repository root (`biome.json`) and checks every workspace under `packages/`.
- Run `docker compose run --rm backend bun run check` to run Biome and TypeScript checks for all workspaces.
  - This script runs both checks sequentially and shows all errors from both tools, even if one fails.
- Run `docker compose run --rm backend bun run format` to apply Biome formatting.
- Keep shared TypeScript options in the root `tsconfig.json` and package-specific options in each workspace's `tsconfig.json`.
- Shared development tools (Biome, TypeScript, etc.) belong in the root `package.json`; workspace-specific dependencies belong in that workspace's `package.json` (for example, `zod` in `shared` and the backend, and `msw` in frontend devDependencies). Workspaces depend on `shared` with `"shared": "workspace:*"`. The frontend's `cn` package replaces `clsx` and `tailwind-merge`; do not add those back.
- **All comments and strings in source code should be in English.**

## Development workflow

- The Dev Container starts `backend` as the workspace container and runs `db`, `keycloak`, and `frontend` alongside it. Compose runs `dev-init` to install dependencies before starting the application services. `NODE_ENV=development` is set only for the dev-server commands; one-off Vite builds inherit no development `NODE_ENV` and therefore use production settings.
- Backend is accessible at `http://localhost:3000` with a health endpoint at `http://localhost:3000/api/health`.
- Frontend is accessible at `http://localhost:5173`.
- Swagger UI is served by the separate `openapi` Compose service at `http://localhost:8081/`; the root contract is at `http://localhost:8081/openapi.yaml`.
- CORS is configured to allow frontend-backend communication in development.

## Database

- PostgreSQL 16 is used as the primary database, running in a Docker container.
- The database is accessible at `postgresql://user:password@db:5432/mydb` from within Docker containers.
- Prisma ORM 7 is used for database access and schema management.
- **Important**: Prisma 7 requires importing `PrismaClient` from the generated client path (`../../node_modules/.prisma/client`), not from `@prisma/client`.
- After changing the Prisma schema, run `docker compose run --rm backend bun run --filter backend db:generate` to regenerate the client.
- Prisma migration history starts with `20261126000000_init`. For a database that was previously managed with `db:push`, mark that baseline as applied before `db:deploy`; the Keycloak/task-owner migration workflow is documented in `packages/backend/README.md`.
- Database volumes persist data across container restarts.

## Backend structure

- **`src/app.ts`**: `createApp(deps)` builds the Hono app (deps-injection middleware, request logging, CORS, error/not-found handlers, and all `/api` routes). It and everything it imports must not load runtime singletons such as `lib/prisma` or `authz/authorization`.
- **`src/deps.ts`**: Type-only `AppDeps` (`prisma`, `canAccess`, `jwks`, `issuer`, `audience`). `createApp` stores them in Hono context as `deps`; handlers and `authenticate` read them with `c.get('deps')` instead of importing the Prisma client, Casbin authorization, or Keycloak configuration directly.
- **`src/index.ts`**: Production entry point; reads the `KEYCLOAK_*` environment variables, wires the real Prisma client, Casbin `canAccess`, and remote JWKS into `createApp`, and exports the Bun server config.
- **Backend tests**: Build a fresh app per test with `createApp()` and fake deps (`mock()` task delegate methods, a mocked `canAccess`, and `createLocalJWKSet` for signing test tokens). Import `src/app.ts`, not `src/index.ts`. Do not use `mock.module()`: Bun runs all test files in one module registry, `mock.restore()` does not undo module mocks, and the replacement leaks into later test files. `spyOn` on shared objects such as `logger` is fine when restored in `afterEach`.
- **`src/handlers/<resource>/`**: One directory per resource (e.g., `handlers/tasks/`):
  - `schemas.ts`: Re-exports the contract schemas from `shared/tasks` (`CreateTaskBody`, `UpdateTaskBody`, `TaskResponse`, `ListTasksResponse`, `ErrorResponse`, `ValidationErrorResponse`, `TaskStatus`) and defines backend-only schemas such as `TaskIdParams`. Edit request/response rules in `packages/shared`, not here.
  - `handlers.ts`: Handler arrays built with `createFactory().createHandlers()` (`hono/factory`) and named `<operationId>Handlers` (`listTasksHandlers`, `getTaskHandlers`, `createTaskHandlers`, `updateTaskHandlers`, `deleteTaskHandlers`). Shared per-route steps are middleware in the chain; `loadAuthorizedTask(action)` loads a task with `findUnique`, checks Casbin access, sets `task` in context, and responds 404 for both missing and forbidden tasks so other users' task IDs are not disclosed.
  - `routes.ts`: A chained sub-app (`new Hono<AuthEnv>().use('*', authenticate).get(...)...`) mounted by `createApp` with `app.route('/api/tasks', taskRoutes)`. Keep routes chained so `TaskRoutes` retains route types.
- **Response serialization**: Build response bodies by parsing with the response Zod schema (`toTaskResponse` uses `TaskResponse.parse`). Zod objects drop undeclared keys, so database fields such as `ownerId` or newly added columns are never exposed implicitly; a mismatch throws and becomes a generic 500.
- **Request validation errors**: Pass `validationHook` from `src/middleware/validation.ts` as the third argument of every `hono-openapi` `validator()`. It returns `{ error: 'Request validation failed', issues: [{ path, message }] }` (the `ValidationError` schema) instead of the default body that echoes submitted data; issue paths are formatted by `toValidationIssues` from `shared/validation`, which the frontend also uses for client-side validation. Malformed JSON bodies are rejected by Hono with an `HTTPException` and return `{ error }` through `app.onError()`; the contract's `BadRequest` response covers both shapes.
- **Task listing authorization**: `listTasksHandlers` evaluates four constant Casbin checks (list/read for any task and for owned tasks) and filters in the database query instead of calling `canAccess` per task. This relies on policies being scoped only to `any` or `owner`; revisit it if a new policy scope is added to `src/authz/model.ts`.
- **`src/lib/`**: Shared utilities and configurations (e.g., Prisma client and Pino logger)
- **`src/middleware/`**: Shared Hono middleware, including Pino-backed structured request logging
- **Authentication and authorization**: `src/middleware/auth.ts` verifies Keycloak access-token signatures through remote JWKS and validates issuer/audience/expiry; it puts only the token subject (`sub`) in Hono Context. Task permissions, `admin`/`user` role assignments, and ownership checks are evaluated by Casbin in `src/authz/authorization.ts`, with policies persisted to Prisma's `CasbinRule` table. Base task policies are installed by a Prisma migration, not seeded at application startup; operator-managed changes require restarting the backend to reload its in-memory enforcer. New authenticated subjects are assigned the default `user` role. Grant an administrator with `docker compose run --rm -e CASBIN_SUBJECT=<keycloak-subject> backend bun run --filter backend authz:grant-admin`. Local Keycloak imports `keycloak/realm-export.json`, loads the custom login theme from `keycloak/themes/task-app`, and disables theme caching for development; the development-only `alice`/`alice` and `bob`/`bob` users and direct access grants must never be used outside local development. Use Authorization Code with PKCE for production browser clients.
- Backend logs are JSON written to standard output. Configure the Pino minimum log level with `LOG_LEVEL` (defaults to `info`); Compose forwards the host variable to the backend container. The request middleware generates a UUID per request, stores it with a request-scoped Pino child logger in Hono context, and returns it as `X-Request-ID`; use `c.get('logger')` in request handlers to keep log events correlated. Pino redacts common credential fields in structured log fields at the top level and up to five nested levels. Do not log raw exception messages or stacks because they can contain secrets. Unexpected errors are handled by `app.onError()` and return a generic JSON 500; unmatched routes use `app.notFound()` and return JSON 404. Map only known Prisma missing-record errors to 404 rather than catching all database errors.
- **OpenAPI & Validation (`hono-openapi`)**:
  - The canonical OpenAPI 3.1.0 contract is the root-level `openapi/openapi.yaml`, independent of either workspace. Keep it aligned with the backend route handlers and their runtime Zod validation schemas.
  - The separate `openapi` service in `compose.yaml` serves Swagger UI and the YAML on port 8081 using `docker/openapi.conf.template`; its read-only volume mount keeps the contract outside both packages.
  - The OpenAPI service reverse-proxies `/api/` requests to the backend so the spec's relative `servers.url: /api` works from the UI's origin without CORS. Keep this proxy path aligned with the contract's `servers` entry.
  - Use `validator('param' | 'json' | 'query', Schema)` from `hono-openapi` for runtime request validation. Do not add OpenAPI operation metadata to handlers; documentation belongs in the root YAML.
  - The backend build intentionally marks `zod-to-json-schema` external. `hono-openapi` depends on `@standard-community/standard-json`, which contains an optional literal import of this package; Bun still tries to resolve it at build time even though the runtime import is caught when the package is absent. Current schemas use Zod v4, whose adapter does not need `zod-to-json-schema`. It also marks `@prisma/client` external because `casbin-prisma-adapter` has a fallback runtime import; the application passes its generated Prisma client instance, so that fallback is not used. Remove either external flag only after the dependency chain no longer causes an unresolved-import error, and verify that the backend bundle can be built and started.
- **API documentation**: Available at `http://localhost:8081/` (Swagger UI)
- **OpenAPI spec**: Available at `http://localhost:8081/openapi.yaml`; edit `openapi/openapi.yaml` at the repository root.

## Shared schemas (`packages/shared`)

- The single source of the task API's validation rules. The backend validates requests and serializes responses with these schemas; the frontend derives its types and constants from them and validates form request bodies with them before sending. Keep the schemas aligned with `openapi/openapi.yaml` by hand; Orval or other code generators are intentionally not used.
- The package has no build step: `package.json` `exports` point at TypeScript sources, which Bun (backend runtime, `bun build`, tests) and Vite/Storybook (frontend) compile directly. Add new entry points to `exports`.
- Entry points:
  - `shared/task-constants`: `TASK_STATUSES`, `TaskStatus`, and `TASK_TITLE_MAX_LENGTH`. It must not import zod, so screens that need only constants do not bundle zod.
  - `shared/tasks`: Zod schemas named after the contract components (`TaskStatus`, `TaskTitle`, `CreateTaskBody`, `UpdateTaskBody`, `TaskResponse`, `ListTasksResponse`, `ErrorResponse`, `ValidationErrorResponse`) and their types. Request body types are `z.input` (what a client sends); response types are `z.output`.
  - `shared/validation`: `ValidationIssue`, `toValidationIssues()` (schema issues → `{ path, message }` with dot-separated paths), and `validate(schema, value)`, which returns `{ success, data }` or `{ success: false, issues }` in the API's 400 issue shape.
- `TaskTitle` trims surrounding whitespace before its 1–200 character checks, so whitespace-only titles are rejected and stored titles have no surrounding whitespace. Descriptions are not trimmed by the schema.
- Do not import runtime-specific code (Prisma, Hono, React, browser or Bun APIs) into `packages/shared`; both runtimes load it. Its `tsconfig.json` enables `noUnusedLocals`/`noUnusedParameters` because the frontend type-checks these sources with its stricter options.
- Run its tests with `docker compose run --rm backend bun run --filter shared test`.

## Frontend structure

- **`src/main.tsx`**: React Router route table and application bootstrap; initializes `AuthProvider` before mounting the app and provides the app-wide `SWRConfig` from `src/lib/swr-config.ts`. All screens render under the `AppLayout` layout route. A pathless child route's `errorElement` renders `RouteErrorBoundary` inside the sidebar layout, and the layout route has its own `errorElement` as a fallback. Task screens are loaded with `React.lazy` to split route code from the initial bundle; route wrappers read `:id` with `useTaskIdParam()` and pass it as both `taskId` and `key`. Imports the shared stylesheet and route screens from `src/pages/`.
- **`src/pages/tasks/`**: Task list, task detail, create/edit screens, and their tests. Global not-found screen stays in `src/pages/`.
- **`src/layout/sidebar-layout.tsx`**: Shared sidebar layout and navigation, including sign-in status and the Keycloak logout action.
- **`src/layout/app-layout.tsx`**: Layout route element that renders `SidebarLayout` once and wraps the `Outlet` in `Suspense` with `PageLoadingSkeleton`, so only page content shows the loading placeholder. Page components, `NotFound`, and `RouteErrorBoundary` must not wrap themselves in `SidebarLayout`.
- Use React Router's `Link` with `to` for internal navigation instead of plain `<a href>`; keep normal anchors for external links and browser-native destinations.
- **`src/components/`**: Shared components such as error messages, loading states, page content layout, and `PageLoadingSkeleton`. The page-loading fallback is a content-area placeholder (not the sidebar) that composes `PageContent` and the generated `src/components/ui/skeleton.tsx` primitive. Keep task-specific components under `src/pages/tasks/components/`.
- **`src/lib/`**: Shared frontend utilities and configuration, including the Keycloak auth client (`keycloak.ts`), session-expiry events (`session.ts`), API error types/retry policy/field-error lookup (`errors.ts`), and the global SWR configuration (`swr-config.ts`). `keycloak.ts` exports `createAuthClient(keycloak)` and the app-wide `authClient`; tests build an `AuthClient` from a fake Keycloak object instead of contacting a server. The frontend uses `keycloak-js` with Authorization Code and PKCE; defaults are `http://localhost:8080`, realm `task-app`, and client `task-web`, overridable with `VITE_KEYCLOAK_URL`, `VITE_KEYCLOAK_REALM`, and `VITE_KEYCLOAK_CLIENT_ID`.
- **`src/components/auth-provider.tsx`**: Initializes the Keycloak browser session without redirecting unauthenticated visitors; shows a React login prompt and withholds application routes until authentication succeeds. It accepts an optional `client` (`AuthClient`, defaulting to `authClient`) for tests.
- **Session expiry**: When the access token cannot be refreshed, `authClient.getAccessToken()` calls `notifySessionExpired()` and throws a 401 `ApiError`; `src/api/tasks.ts` also calls it for any 401 response. `AuthProvider` subscribes with `onSessionExpired()` and returns to the login prompt with `SESSION_EXPIRED_MESSAGE`. Route new authenticated API clients through the same path.
- **`src/pages/tasks/components/status-badge.tsx`**: Task status badge used by task list and detail pages.
- **Task statuses**: `TASK_STATUSES` and the `TaskStatus` type are re-exported by `src/api/tasks.ts` from `shared/task-constants`; keep the contract's `TaskStatus` schema aligned with them. Display labels and badge styles live in `src/pages/tasks/task-status.ts` (`TASK_STATUS_LABELS`, `TASK_STATUS_BADGE_STYLES`); the edit form's status options are generated from `TASK_STATUSES`.
- **`src/pages/tasks/components/task-query-fallback.tsx`**: Shared loading, error/retry, and not-found content for screens that load a single task (detail and edit).
- Frontend tests use Bun's test runner, React Testing Library, `user-event`, `happy-dom`, and MSW. Keep page-level test files beside their screens (`list.test.tsx`, `detail.test.tsx`, and `form.test.tsx`) and unit tests beside their modules (`api/tasks.test.ts`, `lib/keycloak.test.ts`, `components/auth-provider.test.tsx`), with each test case spelling out its SWR and router providers inline rather than extracting `TestProviders` or `CurrentPath` helpers. Use React Router routes to assert navigation results. The frontend `bunfig.toml` preloads `test-setup.ts`, which registers happy-dom, runs React Testing Library's `cleanup()` after each test, and exports `createTestNetwork` to set up MSW's fetch interceptor, network lifecycle, and shared `onUnhandledFrame: "error"`/`context.quiet` options. Keep operation-specific task handlers and their aggregator in `src/api/tasks.msw.ts`, with deterministic typed response fixtures in `src/api/tasks.fixtures.ts`. The create and update MSW handlers validate request bodies with the shared schemas and return the backend's 400 `ValidationError` body for invalid ones before applying a per-test response; `onRequest` callbacks still receive every body. Use `network.use()` for per-test handler overrides; `createTestNetwork` resets overrides after each test. Use wildcard MSW URL patterns such as `*/api/tasks` so handlers match the API path regardless of `VITE_API_URL`'s origin. Because `msw/node` does not intercept Bun's native `fetch`, use `defineNetwork` with `FetchInterceptor` from `@mswjs/interceptors/fetch/web`. The frontend `tsconfig.json` sets `customConditions: ["browser"]` so TypeScript resolves the browser variant consistently for MSW and `@mswjs/interceptors`, removing the nominal Node/browser type mismatch. Under happy-dom, `waitFor(() => queryByRole('alertdialog'))` can hang right after a delayed MSW response is released; poll a cheap text query instead and assert the role afterwards. Run tests with `docker compose run --rm frontend bun run --filter frontend test`.
- **`src/api/tasks.ts`**: Typed task API client. `Task`, `TaskInput`, and `TaskUpdate` are aliases of the shared schema types, imported with `import type` so zod is not bundled with every screen. It adds a refreshed Keycloak access token as a Bearer token to authenticated requests and keeps validation `issues` from 400 responses on `ApiError`.
- **`src/api/tasks.hooks.ts`**: SWR hooks and cache keys for tasks (`taskKeys`, `useTasks`, `useTask`, `useCreateTask`, `useUpdateTask`, `useDeleteTask`). Pages use these hooks instead of calling `useSWR`/`useSWRMutation` with literal keys. The mutation hooks update the `/tasks` list cache. Create and update also write the detail cache. Delete removes the detail entry with `cache.delete` so a mounted detail view does not re-render as "not found" before navigating away. Set `VITE_API_URL` to override the default `http://localhost:3000/api` base URL. See `src/api/tasks.msw.ts` for typed MSW handlers.
- **`src/index.css`**: Tailwind CSS v4 import and shadcn/ui theme tokens. Keep page-level styling in Tailwind utility classes and reuse generated components from `src/components/ui/`.
- **Content Security Policy**: `index.html` sets the frontend CSP with a meta tag. It allows same-origin assets, the local backend and Keycloak API connections, and the Vite HMR WebSocket. Inline styles are allowed for Vite's development CSS injection; inline scripts and `eval` remain disallowed. Update `connect-src` for non-local API/Keycloak origins when deploying. A meta policy cannot set `frame-ancestors`; configure CSP response headers at the production HTML host if that directive or a stricter production policy is needed.
- **`.storybook/`**: Storybook configuration for the frontend. Stories are colocated with the components they document; import `src/index.css` in the preview so stories use the app theme and Tailwind styles. Register `@storybook/addon-docs` to render autodocs pages; the `autodocs` tag alone is not sufficient. Run with `docker compose run --rm -p 127.0.0.1:6006:6006 frontend bun run --filter frontend storybook` and build with `docker compose run --rm frontend bun run --filter frontend build-storybook`.
- **Chromatic (visual regression testing)**: Storybook stories are snapshotted and compared in Chromatic, from GitHub Actions on push and locally in Docker.
  - **CI**: `.github/workflows/chromatic.yml` runs on pushes that touch `packages/frontend/`, `packages/shared/`, `bun.lock`, or the workflow (and on manual dispatch). It checks out the full history (`fetch-depth: 0`, needed for baselines and TurboSnap), installs with `bun install --frozen-lockfile` using the Bun version pinned in the workflow (keep it in step with the Docker image), builds Storybook with `--stats-json`, and publishes with `chromaui/action` (pinned to the same version as the `chromatic` devDependency) using `workingDir: packages/frontend` and `chromatic.config.json`. The token comes from the `CHROMATIC_PROJECT_TOKEN` repository secret. Because `exitZeroOnChanges` is set, the job passes when snapshots change; Chromatic's GitHub integration reports review status on the commit separately. TurboSnap becomes available after 10 CI builds.
  - **Configuration**: `chromatic` is a frontend devDependency configured by `packages/frontend/chromatic.config.json`: `storybookBuildDir: "storybook-static"`, `storybookBaseDir: "packages/frontend"` (maps monorepo paths for TurboSnap), `onlyChanged: true` (TurboSnap), and `exitZeroOnChanges: true` (visual changes are reviewed in the Chromatic web app instead of failing the command).
  - **Build script**: The CLI detects npm and cannot build Storybook in the Bun image (no `npm`), so the frontend `chromatic` script runs `storybook build --stats-json storybook-static` first (the stats file feeds TurboSnap) and the CLI only uploads the prebuilt `storybook-static`. Do not switch back to `buildScriptName`.
  - **Token**: `CHROMATIC_PROJECT_TOKEN` lives in the gitignored root `.env` (template: `.env.example`), and Compose passes it to the `frontend` service. Never commit the token or put it in `chromatic.config.json`.
  - **Running**: Commit first, then run `docker compose run --rm frontend bun run --filter frontend chromatic`. The CLI reads Git history from the bind-mounted `.git` and records baselines per commit and branch. Rebuilding a commit that already has a build requires `--force-rebuild` (run `bunx chromatic --force-rebuild` from `packages/frontend` after building Storybook), and Chromatic compares it against the latest build on that commit.
  - **Review**: New stories and visual changes show up as "need review" on the build page. Accept intended changes to make them the baseline; deny unintended ones and fix the code. Unreviewed snapshots are not baselines, so later builds keep reporting them.
  - **Quota and TurboSnap**: The Free plan allows 5,000 snapshots per month (TurboSnaps count as 0.2); every new story, viewport, or mode adds a snapshot per build. Chromatic enables TurboSnap only after at least 10 builds from CI, so local builds snapshot every story (the CLI warns "TurboSnap not available for your account"); keep `onlyChanged` so it starts working once CI builds exist.
  - **Stable snapshots**: `.storybook/preview.ts` sets `chromatic.pauseAnimationAtEnd: true` globally because Chromatic otherwise resets CSS animations to their first frame, capturing tw-animate-css `animate-in` overlays (Select content, dialogs) at opacity 0. To snapshot an open overlay, add a story with a `play` function from `storybook/test` that opens it (see `UI/Select` `Open`), query portal content with `screen`, and wrap the story in a `min-h-*` decorator so the portal fits in the snapshot. Fonts need no extra setup: `src/index.css` imports `@fontsource-variable/geist`, and Chromatic waits for fonts before capturing. The `secondary` theme tokens are lavender, so the To do status badge is intentionally purple-tinted.
  - **Page stories (MSW)**: `msw-storybook-addon` is registered in `.storybook/main.ts`, and `.storybook/preview.ts` runs `mswLoader()` from `msw-storybook-addon/csf3`. The worker script `.storybook/public/mockServiceWorker.js` (served through `staticDirs`) is generated by `msw init` and kept in sync with the installed `msw` by `msw.workerDirectory` in the frontend `package.json`; do not edit it by hand (Biome ignores it). Page stories (`src/pages/tasks/{list,detail,form}.stories.tsx`) register the typed handlers from `src/api/tasks.msw.ts` with `msw.use(...)` in each story's `beforeEach`; handlers reset between stories. Wrap them with `withPageProviders(path)` from `src/pages/tasks/story-providers.tsx` (a `MemoryRouter` and an isolated SWR cache with retries and focus revalidation disabled). Pages need no Keycloak stub: unauthenticated `authClient.getAccessToken()` resolves to `undefined` without contacting Keycloak. End each page story with a `play` step that waits for the loaded content so Chromatic captures the settled state. For form validation states, trigger the app's schema validation (for example a whitespace-only title) instead of submitting an empty `required` field, whose native tooltip is browser-specific.
  - **Local verification**: The Claude desktop app's built-in browser cannot register service workers, so verify MSW-backed stories in a regular browser or headless Chromium (for example the `mcr.microsoft.com/playwright` image serving `storybook-static` on `localhost`).
- **`components.json`**: shadcn/ui registry and component aliases. Keep source aliases aligned with existing directories; set the `utils` alias to `cn` so generated UI components import the class helper directly. UI imports use the `@/` alias configured in Vite and the frontend TypeScript config.
- The frontend uses Vite 7 with `@vitejs/plugin-react` 4.7+; keep their peer-dependency ranges compatible when upgrading frontend tooling. Vite 7 requires Node.js 20.19+ or 22.12+ when running under Node; this project runs it with Bun in Docker.
- Tailwind CSS v4 is integrated with `@tailwindcss/vite`; use `bunx shadcn add <component>` from `packages/frontend` to add UI primitives.
- Treat shadcn/ui components in `src/components/ui/` as generated primitives: generally do not change their internals. Prefer configuring or composing them at call sites; modify a primitive only when the task specifically requires it and there is no suitable alternative.
- Keep shadcn/ui primitives limited to components currently used by the app; remove unused generated subcomponents and exports instead of retaining the full generated catalog.
- Biome's CSS parser has `tailwindDirectives` enabled for the Tailwind v4 directives in `src/index.css`.
- The frontend uses Geist Variable as the bundled font; do not add external font/CDN requests.
- SWR cache keys use `/tasks` and `/tasks/:id` (`taskKeys` in `src/api/tasks.hooks.ts`); use `useSWR` for GET requests and `useSWRMutation` for create, update, and delete requests, wrapped in those hooks.
- **Frontend error handling**: `src/api/tasks.ts` throws the shared `ApiError` from `src/lib/errors.ts` with the HTTP status; `isRetryableError` excludes HTTP client errors from retry. The app-wide `SWRConfig` in `src/lib/swr-config.ts` retries network and server errors at most twice. Query screens show inline retry actions, retain stale data during revalidation failures, and do not offer retries for 4xx responses. Mutation failures stay in the form or page that initiated the operation. Before sending, the task form builds the request body and validates it with `validate(CreateTaskBody | UpdateTaskBody, body)` from the shared package; `assertValid()` in `src/lib/errors.ts` throws a `RequestValidationError` whose `issues` have the API's shape. `getFieldError()` reads issues from both `RequestValidationError` and `ApiError`, so client-side and API validation errors appear next to the same fields. Keep zod-using imports (`shared/tasks` values, `shared/validation`) in the lazily loaded form route, not in modules shared by every screen. React Router's parent `errorElement` renders `RouteErrorBoundary` for unexpected route/render errors; it is separate from SWR and event-handler error handling.
- The task UI intentionally stays minimal: list, details, create, edit, and delete. Use the shadcn/ui AlertDialog to confirm task deletion, and show deletion errors inline with the shared ErrorMessage component instead of native browser dialogs. `AlertDialogAction` closes the dialog on click, so delete handlers call `event.preventDefault()` to keep it open until the request finishes. While deleting, mark the dialog buttons `aria-disabled` instead of `disabled`: the dialog focuses one of them, and disabling a focused button breaks the dialog's focus trap. Ignore repeated clicks and `onOpenChange` while pending. The create (`TaskCreate`) and edit (`TaskEdit`) screens share `TaskFormFields`, which owns its state, initialized once from `initialValues` (render it with `key={task.id}` instead of syncing fetched data with `useEffect`). The form only edits title, description, and status; priority and due-date fields are not part of this UI.
- The task API accepts a required title (1–200 characters after trimming surrounding whitespace) and optional description on create, and optional title, nullable description, and optional status (`TODO`, `IN_PROGRESS`, `DONE`) on update. The form trims title and description, omits an empty description on create, and sends `null` for a cleared description on update.
- Frontend dependencies for SWR and Lucide icons are installed in the frontend workspace. Run frontend checks with `docker compose run --rm frontend bun run --filter frontend typecheck` and builds with `docker compose run --rm frontend bun run --filter frontend build`.

## Common tasks

- **Add a dependency to a workspace**:

  ```sh
  docker compose run --rm backend bun add <package> --filter <workspace-name>
  # Example: docker compose run --rm backend bun add zod --filter backend
  ```

- **Add a dev dependency to a workspace**:

  ```sh
  docker compose run --rm backend bun add -d <package> --filter <workspace-name>
  ```

- **Add a shared dev tool to the root**:

  ```sh
  docker compose run --rm backend bun add -d <package>
  ```

- **Rebuild the Docker image after Dockerfile changes**:

  ```sh
  docker compose build
  ```

- **Run Prisma commands**:

  ```sh
  # Generate Prisma Client
  docker compose run --rm backend bun run --filter backend db:generate

  # Push schema changes to database (development)
  docker compose run --rm backend bun run --filter backend db:push

  # Create and run migrations (production)
  docker compose run --rm backend bun run --filter backend db:migrate

  # Apply committed migrations to a database
  docker compose run --rm backend bun run --filter backend db:deploy

  # Open Prisma Studio
  docker compose run --rm backend bun run --filter backend db:studio
  ```
