# samelhag.dev

Source for [samelhag.dev](https://samelhag.dev), the personal site of Sam Elhag, a mechanical and software engineer in Pittsburgh, PA.

It's a .NET 10 Blazor app. The main piece is a heat transfer simulation around a NACA 0012 airfoil that runs in the browser: a panel method for the flow, a finite-difference energy equation for the temperature, and validation against known results.

## The simulation

`/heatsimulation` runs the solver live; `/projects/heat-transfer` explains it.

- **Flow:** Hess–Smith panel method with 120 cosine-spaced panels and a Kutta condition, giving inviscid, incompressible flow around the airfoil. It is re-solved (about 0.5 s) only when the angle of attack changes; airspeed just rescales it.
- **Heat:** the energy equation on a 560 × 240 grid (134,400 nodes, h = c/336) in SI units. Explicit Euler at the largest stable time step, central-difference diffusion, first-order upwind convection, and the airfoil held at the wall temperature.
- **Controls:** effective diffusivity (0.1–1.0 m²/s), airspeed (20–100 m/s, up to Mach 0.3), wall temperature (300–800 K), and angle of attack (−10° to 15°).
- **Measured from the solution:** surface-averaged Nusselt number and wall heat flux from the wall temperature gradient, lift coefficient from the panel solution, plus Péclet and Reynolds numbers.
- **Validation** (`samelhag.dev.Tests/Simulation/validate.cjs`, run in CI): Cl = 0.618 at 5° against about 0.60 for inviscid flow, and Nu within 0.5% of slip-flow flat-plate theory (1.128 Pe^½) at Pe = 100. Accuracy falls to 18% low by Pe = 1000, which is where the sliders stop.
- **Rendering:** one `Uint32Array` fill of a reused `ImageData` and a single `putImageData` per frame. The solver gets about 9 ms of each frame.

The simulation page also lists what the model simplifies: inviscid flow, an effective rather than molecular diffusivity, temperature as a passive scalar, and a staircase wall.

## How the site works

- **Static pages.** Every page is server-rendered HTML with Blazor's enhanced navigation between pages. Only the contact form (`Contact.razor`) is interactive, over a Blazor Server circuit, so reading the site doesn't hold a server connection open.
- **Small scripts instead of components** (`wwwroot/js`): `site-interop.js` handles the skip link, the mobile drawer, moving focus to each new page's heading, and starting the simulation and KaTeX on the pages that need them. `heat-physics.js` is the solver on its own (shared with the Node validation) and `heatSimulation.js` draws it. `command-palette.js` is a Ctrl/⌘K jump menu whose entries the server writes into the page, and `maze-background.js` draws the background (a single still frame for `prefers-reduced-motion`, and paused on the simulation page).
- **Contact form.** MailKit over SMTP with STARTTLS. The page has a honeypot field, a minimum fill time, and a per-visit cooldown. `EmailService` re-validates every message server-side (a Blazor circuit can be driven directly) and enforces a site-wide cap of 10 messages per 10 minutes (`ContactRateLimiter`), so spam can't burn through the sending account. Visitors' addresses aren't logged.
- **Security headers.** Middleware in `Hosting/SecurityHeaders.cs` sets a Content-Security-Policy with a per-request nonce (used by the import map and the inline JSON blocks), plus `nosniff`, referrer, permissions, and frame policies. The policy allows no third-party hosts: fonts and KaTeX are served from the site. `Hosting/CanonicalHost.cs` redirects www to the main address. HSTS is on outside Development, and `web.config` removes IIS's `X-Powered-By` header.
- **Content is code.** Every public page is listed once, in `Data/SitePages.cs`, which drives the menu, the command palette, and `/sitemap.xml`. Identity and links are in `Data/SiteInfo.cs`, projects in `Data/Projects.cs`, and page copy in the `.razor` files.
- **Theme.** Tokens are CSS custom properties in `wwwroot/app.css`, mirrored in `Components/Layout/SiteTheme.cs` for MudBlazor. Type is IBM Plex Sans and IBM Plex Mono, served from `wwwroot/fonts`.
- **SEO.** A `<Seo>` component emits the title, description, canonical URL, and Open Graph and Twitter tags. There's also schema.org `Person` JSON-LD, a generated `/sitemap.xml`, `robots.txt`, and a web manifest.

## Routes

| Route | Page |
|---|---|
| `/` | Home: intro, featured project, tools |
| `/about` | About, in prose; `/about?view=model` shows it as C# |
| `/interests` | Interests |
| `/projects` | Projects, from `ProjectCatalog` |
| `/projects/heat-transfer` | Simulation case study |
| `/heatsimulation` | Live simulation and its equations |
| `/contact` | Contact form (the only interactive page) |
| `/sitemap.xml` | Generated from `SitePages` |
| `/.well-known/security.txt` | Where to report a vulnerability |
| `/not-found`, `/error` | 404 and error pages (`noindex`) |
| `/health`, `/alive` | Health checks, Development only |

## Tech stack

| | |
|---|---|
| Runtime | .NET 10, Blazor Web App (static SSR, Interactive Server for the contact form) |
| Components | MudBlazor 9.17, loaded only on the contact page (form inputs, snackbars) |
| Client | Vanilla JavaScript and the Canvas 2D API |
| Math | KaTeX 0.19.5, served from `wwwroot/lib/katex` and loaded only on the two pages that need it |
| Email | MailKit 5.2 (MimeKit.Core, no BouncyCastle) |
| Local orchestration | Aspire 13.6 AppHost with OpenTelemetry and health checks |
| Tests | xUnit v3, with the whole site run in memory (WebApplicationFactory) and coverage (coverlet, ReportGenerator); Node for the solver validation; TypeScript to type-check the JavaScript |
| CI and hosting | GitHub Actions: checks on GitHub-hosted runners, deploys to IIS on a self-hosted Windows runner, behind nginx |

## Project structure

```text
samelhag.dev/
├── samelhag.dev/                  Web app (the deployed site)
│   ├── Components/
│   │   ├── App.razor              Document shell
│   │   ├── Layout/                MainLayout (header, drawer), NavMenu, SiteFooter, SiteTheme
│   │   ├── Pages/                 One component per route
│   │   └── Shared/                Seo, PageHeader, ProjectCard, AirfoilGlyph, Icon
│   ├── Data/                      SitePages, SiteInfo, ProjectCatalog, CommandPalette, Sitemap, SecurityTxt
│   ├── Hosting/                   Security headers, www redirect, HEAD support
│   ├── Models/                    ContactFormModel
│   ├── Services/                  EmailService, SmtpMailSender, ContactRateLimiter, CspNonce
│   ├── wwwroot/                   app.css, js/, fonts/, lib/katex/, images, robots.txt, manifest
│   └── web.config                 IIS settings (removes X-Powered-By)
├── samelhag.dev.AppHost/          Aspire host for local development
├── samelhag.dev.ServiceDefaults/  OpenTelemetry and health checks
├── samelhag.dev.Tests/            xUnit tests, including the whole site run in memory
│   └── Simulation/validate.cjs    Solver validation (Node)
├── types/site-globals.d.ts        Types for the JavaScript type check
├── specs/, .specify/              Spec Kit specs, templates, and the project constitution
├── .github/
│   ├── workflows/ci.yml           Build, checks, tests, coverage (GitHub-hosted, every PR)
│   ├── workflows/codeql.yml       Code scanning (GitHub-hosted, every PR and weekly)
│   ├── workflows/coverage-comment.yml  Posts coverage on PRs, while open and after merge
│   ├── workflows/release-draft.yml  Drafts the release when a new version merges
│   ├── workflows/deploy.yml       Package a release, deploy it to IIS, smoke test, rollback
│   └── dependabot.yml             Weekly dependency update PRs (NuGet, npm, Actions)
├── CHANGELOG.md                   Release notes for each version
├── Directory.Build.props          Version and shared build settings (analyzers, warnings as errors)
├── Directory.Packages.props       Every NuGet package version
├── package.json, tsconfig.json    JavaScript type check (TypeScript, dev only) and the KaTeX version
├── scripts/vendor-katex.cjs       Copies KaTeX from node_modules into wwwroot/lib/katex
├── global.json                    .NET SDK version
├── .config/dotnet-tools.json      Pinned .NET tools (ReportGenerator, for coverage)
└── .editorconfig                  Formatting rules, checked in CI
```

## Getting started

Requires the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0), plus Node 22 for the solver validation and the JavaScript type check. The site has no front-end build step; its one npm library, KaTeX, is a copy checked into `wwwroot`.

```bash
git clone https://github.com/SamElhagDev/samelhag.dev.git
cd samelhag.dev
dotnet run --project samelhag.dev            # http://localhost:5264
dotnet run --project samelhag.dev.AppHost    # with the Aspire dashboard
dotnet test samelhag.dev.slnx
node samelhag.dev.Tests/Simulation/validate.cjs
npm ci && npm run typecheck                  # JavaScript type check
dotnet format --verify-no-changes            # formatting, as CI checks it
```

### Contact form email

The site runs without SMTP credentials; the form then shows an error and logs the failure. Non-secret settings (`Host`, `Port`, `SenderEmail`, `SenderName`, `RecipientEmail`) are under `EmailSettings` in `appsettings.json`, and the app refuses to start if the host, port, or addresses are missing or invalid. Credentials come from the `samelhagdevSMTP` section:

```bash
dotnet user-secrets set "samelhagdevSMTP:Username" "you@gmail.com" --project samelhag.dev
dotnet user-secrets set "samelhagdevSMTP:Password" "your-app-password" --project samelhag.dev
```

With Gmail, use an [App Password](https://myaccount.google.com/apppasswords). In production, set `samelhagdevSMTP__Username` and `samelhagdevSMTP__Password` as environment variables.

## Editing content

| To change | Edit |
|---|---|
| Pages (menu, command palette, sitemap) | `samelhag.dev/Data/SitePages.cs` |
| Name, email, location, social links | `samelhag.dev/Data/SiteInfo.cs` |
| Projects and which one is featured | `samelhag.dev/Data/Projects.cs` |
| Colours, type, spacing | `:root` in `wwwroot/app.css` and `Components/Layout/SiteTheme.cs` (the canvas scripts read the CSS tokens) |
| NuGet package versions | `Directory.Packages.props` |

To add a page, create a component with an `@page` route, a `<Seo>` block, and a `<PageHeader>`, then add one line to `SitePages.All` (set `InNavigation` if it belongs in the menu). The palette and sitemap pick it up, and the tests fail if you forget.

## Pull requests, releases, and deployment

Changes reach `main` only through pull requests (merge commit, squash, or rebase), and `main` requires the **Build and test** check to pass.

**CI** (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`, on GitHub-hosted runners:

1. Build in Release (analyzer warnings fail it), check formatting, type-check the JavaScript, and check that the KaTeX copy matches `package.json`
2. Run the xUnit tests with coverage, and the solver validation
3. Write the coverage summary to the run. On a pull request, `coverage-comment.yml` posts it as a comment, updated on every push, with the change against `main`. After the PR merges (merge commit, squash, or rebase) it adds a "Coverage after merge" comment for the commit that landed, compared with `main` before the merge

**Releases** are numbered with [Semantic Versioning](#versions) and described in [CHANGELOG.md](CHANGELOG.md). When a release PR (new `<Version>` in `Directory.Build.props` and a matching `CHANGELOG.md` entry) merges, `.github/workflows/release-draft.yml` drafts the GitHub Release `vX.Y.Z` on the merged commit with that entry as its notes. A draft deploys nothing; publishing it (tag `vX.Y.Z`) deploys it.

**Deploy** (`.github/workflows/deploy.yml`) runs for a published release, or by hand with an existing tag (to redeploy or roll back):

1. **Package** (GitHub-hosted, read-only): publish the tag with the release version and keep it as a zip artifact of the run. The tagged commit already passed the required CI check on `main`, so it isn't tested again. Nothing is attached to the release, which has only GitHub's source archives; a redeploy publishes the tag again.
2. **Deploy** (the self-hosted Windows runner that hosts IIS): download that artifact, check it against the hash from the package job, back up the current deployment, stop the site, replace its files with the build, and start it
3. Smoke-test `/`, `/projects`, `/heatsimulation`, `/contact`, `/sitemap.xml`, and the main stylesheets, font, and KaTeX; if any step fails, or the run is cancelled, restore the backup

**Keeping pull request code off the server.** The repository is public, so anyone can open a pull request:

- CI uses the `pull_request` trigger on GitHub-hosted runners: pull request code runs on a VM that is thrown away, with a read-only token and no secrets. `pull_request_target` is never used.
- Workflow runs for pull requests from outside collaborators need approval. Check what a pull request changes under `.github/` before approving it.
- The deploy job targets the runner by its `iis-deploy` label and uses the `production` environment, which only accepts `main` and `v*` tags. Pull requests never trigger it. On the server it checks out no code, builds nothing, and has no repository token: it only downloads the run's build artifact and verifies its hash. Nothing a pull request produced is ever deployed.
- The coverage comment is posted by a separate `workflow_run` workflow that treats the CI artifact as data and never runs pull request code.
- Every action is pinned to a commit SHA; Dependabot keeps the pins current.

**CodeQL** (`.github/workflows/codeql.yml`) scans the C#, JavaScript, and workflow files on every pull request, every push to `main`, and weekly.

Dependabot opens one grouped pull request a week per ecosystem: NuGet (including the `reportgenerator` tool), npm, and GitHub Actions. It skips major versions of `Microsoft.AspNetCore.*`, `Microsoft.Extensions.*`, and `System.*`, which move with the .NET version. Dependabot alerts and security updates are on, so a pull request for a published advisory arrives without waiting for the weekly run. High and critical NuGet security advisories also fail the build; low and moderate ones are warnings. KaTeX is tracked through `package.json`: after an update, run `npm ci && npm run vendor:katex` to refresh the copy in `wwwroot/lib/katex` (CI fails until you do). The fonts in `wwwroot/fonts` are not tracked.

The server needs the `samelhagdevSMTP` credentials as environment variables. Production sits behind an nginx reverse proxy, which must send `X-Forwarded-Proto`; if nginx runs on another machine, set the `ReverseProxyAddress` environment variable to the IP address it connects from (see `Hosting/ReverseProxy.cs`). The security headers come from the app itself (see `Hosting/SecurityHeaders.cs`). The workflows run with read-only repository permissions (the coverage comment adds permission to comment) and don't persist the checkout token on the runner.

## Spec-driven development

Features are designed with [Spec Kit](https://github.com/github/spec-kit). Each has a spec, plan, and task list under `specs/`, checked against `.specify/memory/constitution.md`. The specs are records of what was planned at the time; where the site has moved on, the status column says so.

| Spec | Feature | Status |
|---|---|---|
| `001-cfd-simulation-performance` | Typed-array, single-`ImageData` rendering | Shipped; solver since rewritten |
| `002-about-conveyor` | Conveyor-belt timeline on About | Superseded |
| `003-about-timeline-cleanup` | "Path So Far" timeline | Superseded |
| `004-contact-email-send` | MailKit contact form | Shipped |
| `005-home-page-prune-polish` | Home page hero and tech stack | Superseded by the current home page |
| `006-command-palette` | Ctrl/⌘K command palette | Shipped; entries now generated from `SitePages` |
| `007-ide-theme` | Copper and black theme | Shipped, since revised (palette and type) |

## Versions

The site uses [Semantic Versioning](https://semver.org/): a major version removes or renames URLs (or is a redesign), a minor version adds something visitors can see, and a patch fixes something. Release notes are in [CHANGELOG.md](CHANGELOG.md) and on [GitHub Releases](https://github.com/SamElhagDev/samelhag.dev/releases).

## License

All rights reserved. The code is public so it can be read, but no part of it (code, text, images, or design) may be copied, modified, or reused without written permission. See [LICENSE](LICENSE).

Release 1.0.0 was published under the GNU AGPL v3.0; this applies from 1.0.1 onward.

## Contact

Sam Elhag, [samelhag.dev](https://samelhag.dev) · sami.eltaj.elhag@gmail.com · [GitHub](https://github.com/SamElhagDev) · [LinkedIn](https://www.linkedin.com/in/sam-elhag-b82312102/)
