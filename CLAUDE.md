# samelhag.dev

Personal site of Sam Elhag. .NET 10 Blazor Web App. Checked by `.github/workflows/ci.yml` on every pull request; a
published GitHub Release is deployed to IIS by `.github/workflows/deploy.yml`.

## Commands

```bash
dotnet build samelhag.dev.slnx
dotnet test samelhag.dev.slnx              # xUnit: every page in memory (status, headers, nonce, HEAD), email rules, page list; bUnit: the contact form
node samelhag.dev.Tests/Simulation/validate.cjs         # solver vs. the reference numbers quoted on the site (~15 s)
npm ci && npm run typecheck                # type-checks wwwroot/js (no build step; files are served as written)
dotnet format --verify-no-changes          # formatting, as CI checks it
dotnet test --collect:"XPlat Code Coverage" && dotnet tool restore && dotnet reportgenerator -reports:"**/coverage.cobertura.xml" -targetdir:coverage-report  # coverage, as CI reports it
dotnet run --project samelhag.dev          # http://localhost:5264
dotnet run --project samelhag.dev.AppHost  # same site plus the Aspire dashboard
```

## How the site is put together

- **Pages render statically** (prerendered HTML, enhanced navigation between pages). The only interactive
  component is `Components/Pages/Contact.razor` (`@rendermode InteractiveServer`), which also hosts the
  MudBlazor theme, popover, and snackbar providers. Don't add a global render mode back.
- **MudBlazor is for the contact page only**: `App.razor` links its CSS and script there and nowhere else, so the layout and
  every other page are plain HTML and `app.css`. `site-interop.js` makes links to `/contact` load in full, because
  enhanced navigation would not run the script. (Its icon strings are fine anywhere.)
- **Client behaviour lives in `wwwroot/js`**:
  - `site-interop.js`: skip link, full loads for contact links, mobile drawer, focus on the new page's `h1` after navigation, and per-page setup on
    first load and on Blazor's `enhancedload` (starts the simulation, typesets KaTeX, counts up
    `[data-count]` figures).
  - `heat-physics.js`: the solver alone (panel-method flow + finite-difference heat), no DOM. The browser gets it as
    `window.HeatPhysics`; Node `require`s it, which is how `samelhag.dev.Tests/Simulation/validate.cjs` runs it.
  - `heatSimulation.js`: drawing, controls, and statistics for the solver. Binds to element ids in
    `Components/Pages/HeatTransfer.razor`; keep those ids stable.
  - `maze-background.js`: decorative canvas behind every page; holds still on the simulation page.
  - `command-palette.js`: Ctrl/⌘K palette. Its entries come from `Data/CommandPalette.cs`, written into each page as JSON.
  - Canvas colours come from the CSS tokens through `window.siteTheme` (in `site-interop.js`); don't hard-code hex values.
  - Shared globals are typed in `types/site-globals.d.ts` for the type check.
- **Content is code**: every public page is listed once in `Data/SitePages.cs` (it drives the menu, the command palette,
  and `/sitemap.xml`, and a test fails if a routable page is missing from it). Identity and links are in `Data/SiteInfo.cs`,
  projects in `Data/Projects.cs`, copy in the `.razor` files. Years of experience come from the start date in
  `Data/Tenure.cs`; never write the number into copy.
- **Program.cs stays a list of steps**: security headers are in `Hosting/SecurityHeaders.cs`, HEAD support in
  `Hosting/HeadRequests.cs`, the www redirect in `Hosting/CanonicalHost.cs`, what nginx may tell the app in `Hosting/ReverseProxy.cs`, the email pipeline in `Services/ContactFormServices.cs`.
- **Build settings are shared**: `Directory.Build.props` (analyzers, warnings as errors) and `Directory.Packages.props`
  (every NuGet version). Add a package version there, not in a .csproj.
- **Theme in two places**: CSS custom properties in `wwwroot/app.css` and `Components/Layout/SiteTheme.cs`
  (for MudBlazor). Change both together. Copper text uses `--bc-accent-light`; `--bc-accent-deep` is too dark for text.
  The palette is shared with bytecraft.us. `.paper` is the cream surface: it re-points the text, rule, and accent tokens, so
  use tokens inside it, never fixed colours.

## Rules

- **Numbers on the simulation pages must come from the solver.** If you change `heat-physics.js`, rerun
  `samelhag.dev.Tests/Simulation/validate.cjs` and update the figures on `/heatsimulation`, `/projects/heat-transfer`, and
  in `Data/Projects.cs` if they move.
- **Contact form:** keep the decoy field, timing checks, and per-visit cooldown in `Contact.razor`, and the
  server-side validation plus `ContactRateLimiter` in `EmailService` (the enforcement point, since a Blazor
  circuit can be driven directly). Every message goes out through one SMTP account. Log lines go in `Services/ContactLog.cs`;
  never log anything a visitor typed, including their email address.
- **CSP:** `Hosting/SecurityHeaders.cs` sends a Content-Security-Policy with a per-request nonce (`Services/CspNonce.cs`).
  Inline scripts need `nonce="@Nonce"` (see `App.razor`); the policy allows no third-party hosts, so serve
  scripts and fonts from `wwwroot`. KaTeX (`lib/katex`) and IBM Plex (`fonts`, declared in `app.css`) are copies kept with
  their licenses. KaTeX's version is in `package.json`; after changing it run `npm ci && npm run vendor:katex`, or CI fails. A character outside the ranges in `app.css` needs its font file added.
- **Copy:** first person, specific, no filler. Don't add claims about Sam that aren't already on the site or in his repositories.
- **Packages:** add versions to `Directory.Packages.props`. Warnings fail the build, so fix them rather than suppress them,
  unless there's a reason worth a comment (see `ASPIRE010` in the AppHost project).
- **License:** all rights reserved (see `LICENSE`). Don't add open-source license files or headers, and treat third-party code as under its own license.
- Secrets (`samelhagdevSMTP:Username` / `Password`) come from user secrets locally and environment variables in production. Never commit them.

## Pull requests and releases

- Work on a branch and open a pull request; `main` takes merge commits, squash, or rebase, and the **Build and test** check must pass.
- **Versions** are SemVer, read for a website: major = a URL removed or renamed, or a redesign; minor = something
  visitors can see (a page, a project, a simulation feature); patch = fixes. Tests, CI, docs, and refactoring alone
  don't need a release.
- **To release:** set `<Version>` in `Directory.Build.props` and add a `CHANGELOG.md` entry in the pull request;
  the newest entry must be that version. When it merges, `release-draft.yml` drafts the GitHub Release `vX.Y.Z` on
  the merged commit with that entry as its notes; editing the entry on `main` refreshes the draft. Review and
  publish the draft from the Releases page. Publishing is what deploys: `deploy.yml` builds the tag, passes it
  to the deploy job as a run artifact, and deploys it. Releases carry only GitHub's source archives.
- **Workflow security** (the repository is public and the deploy runner is the production server):
  - Pull request workflows run on GitHub-hosted runners only. Never give a `pull_request` job `runs-on: self-hosted`,
    and never use `pull_request_target`.
  - Only `deploy.yml`'s deploy job uses the self-hosted runner (`[self-hosted, iis-deploy]`, environment `production`),
    and it only downloads and verifies the run's build artifact. Building and packaging happen on GitHub-hosted runners.
  - Anything a pull request run produces (artifacts, coverage) is data: never run it, and never deploy it.
  - Pin actions to a full commit SHA with the version in a comment; Dependabot updates them.

## Spec Kit

Features are specced under `specs/` with the `/speckit.*` commands and checked against `.specify/memory/constitution.md`;
keep the constitution in step when the architecture changes. The specs themselves are historical records.
`.specify/scripts/powershell/update-agent-context.ps1` can append to this file; keep anything it adds accurate or remove it.
