# samelhag.dev

Source for [samelhag.dev](https://samelhag.dev), the personal site of Sam Elhag, a mechanical and software engineer in Pittsburgh, PA.

It's a .NET 10 Blazor app. The main piece is a heat transfer simulation around a NACA 0012 airfoil that runs in the browser: a panel method for the flow, a finite-difference energy equation for the temperature, and validation against known results.

## The simulation

`/heatsimulation` runs the solver live; `/projects/heat-transfer` explains it.

- **Flow:** Hess–Smith panel method with 120 cosine-spaced panels and a Kutta condition, giving inviscid, incompressible flow around the airfoil. It is re-solved (about 0.5 s) only when the angle of attack changes; airspeed just rescales it.
- **Heat:** the energy equation on a 560 × 240 grid (134,400 nodes, h = c/336) in SI units. Explicit Euler at the largest stable time step, central-difference diffusion, first-order upwind convection, and the airfoil held at the wall temperature.
- **Controls:** effective diffusivity (0.1–1.0 m²/s), airspeed (20–100 m/s, up to Mach 0.3), wall temperature (300–800 K), and angle of attack (−10° to 15°).
- **Measured from the solution:** surface-averaged Nusselt number and wall heat flux from the wall temperature gradient, lift coefficient from the panel solution, plus Péclet and Reynolds numbers.
- **Validation** (`tests/simulation/validate.cjs`, run in CI): Cl = 0.618 at 5° against about 0.60 for inviscid flow, and Nu within 0.5% of slip-flow flat-plate theory (1.128 Pe^½) at Pe = 100. Accuracy falls to 18% low by Pe = 1000, which is where the sliders stop.
- **Rendering:** one `Uint32Array` fill of a reused `ImageData` and a single `putImageData` per frame. The solver gets about 9 ms of each frame.

The simulation page also lists what the model simplifies: inviscid flow, an effective rather than molecular diffusivity, temperature as a passive scalar, and a staircase wall.

## How the site works

- **Static pages.** Every page is server-rendered HTML with Blazor's enhanced navigation between pages. Only the contact form (`Contact.razor`) is interactive, over a Blazor Server circuit, so reading the site doesn't hold a server connection open.
- **Small scripts instead of components** (`wwwroot/js`): `site-interop.js` handles the skip link, the mobile drawer, moving focus to each new page's heading, and starting the simulation and KaTeX on the pages that need them. `command-palette.js` is a Ctrl/⌘K jump menu, and `maze-background.js` draws the background (a single still frame for `prefers-reduced-motion`, and paused on the simulation page).
- **Contact form.** MailKit over SMTP with STARTTLS. The page has a honeypot field, a minimum fill time, and a per-visit cooldown. `EmailService` re-validates every message server-side (a Blazor circuit can be driven directly) and enforces a site-wide cap of 10 messages per 10 minutes (`ContactRateLimiter`), so spam can't burn through the sending account. Visitors' addresses aren't logged.
- **Security headers.** Middleware in `Program.cs` sets a Content-Security-Policy with a per-request nonce (used by the import map and the JSON-LD script), plus `nosniff`, referrer, permissions, and frame policies. HSTS is on outside Development, and `web.config` removes IIS's `X-Powered-By` header.
- **Content is code.** Identity and links are in `Data/SiteInfo.cs`, projects in `Data/Projects.cs`, and page copy in the `.razor` files.
- **Theme.** Tokens are CSS custom properties in `wwwroot/app.css`, mirrored in `Components/Layout/SiteTheme.cs` for MudBlazor. Type is IBM Plex Sans and IBM Plex Mono.
- **SEO.** A `<Seo>` component emits the title, description, canonical URL, and Open Graph and Twitter tags. There's also schema.org `Person` JSON-LD, `sitemap.xml`, `robots.txt`, and a web manifest.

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
| `/not-found`, `/error` | 404 and error pages (`noindex`) |
| `/health`, `/alive` | Health checks, Development only |

## Tech stack

| | |
|---|---|
| Runtime | .NET 10, Blazor Web App (static SSR, Interactive Server for the contact form) |
| Components | MudBlazor 9.6 (theme provider, form inputs, snackbars) |
| Client | Vanilla JavaScript and the Canvas 2D API |
| Math | KaTeX 0.16.9, loaded only on the two pages that need it |
| Email | MailKit 4.17 |
| Local orchestration | Aspire 13.1 AppHost with OpenTelemetry, health checks, and service discovery |
| Tests | xUnit; Node for the solver validation |
| Hosting | IIS on a self-hosted Windows runner, behind nginx |

## Project structure

```text
samelhag.dev/
├── samelhag.dev/                  Web app (the deployed site)
│   ├── Components/
│   │   ├── App.razor              Document shell
│   │   ├── Layout/                MainLayout (header, drawer), NavMenu, SiteFooter, SiteTheme
│   │   ├── Pages/                 One component per route
│   │   └── Shared/                Seo, PageHeader, ProjectCard, AirfoilGlyph, Icon
│   ├── Data/                      SiteInfo, ProjectCatalog
│   ├── Models/                    ContactFormModel
│   ├── Services/                  EmailService, ContactRateLimiter, CspNonce
│   ├── wwwroot/                   app.css, js/, images, sitemap.xml, robots.txt, manifest
│   └── web.config                 IIS settings (removes X-Powered-By)
├── samelhag.dev.AppHost/          Aspire host for local development
├── samelhag.dev.ServiceDefaults/  OpenTelemetry, health checks, resilience
├── tests/
│   ├── samelhag.dev.Tests/        xUnit tests
│   └── simulation/validate.cjs    Solver validation
├── specs/, .specify/              Spec Kit specs and templates
└── .github/workflows/dotnet.yml   Build, test, deploy, smoke test, rollback
```

## Getting started

Requires the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0), plus Node 22 for the solver validation.

```bash
git clone https://github.com/SamElhagDev/samelhag.dev.git
cd samelhag.dev
dotnet run --project samelhag.dev            # http://localhost:5264
dotnet run --project samelhag.dev.AppHost    # with the Aspire dashboard
dotnet test samelhag.dev.slnx
node tests/simulation/validate.cjs
```

### Contact form email

The site runs without SMTP credentials; the form then shows an error and logs the failure. Non-secret settings (`Host`, `Port`, `SenderEmail`, `SenderName`, `RecipientEmail`) are under `EmailSettings` in `appsettings.json`. Credentials come from the `samelhagdevSMTP` section:

```bash
dotnet user-secrets set "samelhagdevSMTP:Username" "you@gmail.com" --project samelhag.dev
dotnet user-secrets set "samelhagdevSMTP:Password" "your-app-password" --project samelhag.dev
```

With Gmail, use an [App Password](https://myaccount.google.com/apppasswords). In production, set `samelhagdevSMTP__Username` and `samelhagdevSMTP__Password` as environment variables.

## Editing content

| To change | Edit |
|---|---|
| Name, email, location, social links, navigation | `samelhag.dev/Data/SiteInfo.cs` |
| Projects and which one is featured | `samelhag.dev/Data/Projects.cs` |
| Colours, type, spacing | `:root` in `wwwroot/app.css` and `Components/Layout/SiteTheme.cs` |
| Command palette entries | `ACTIONS` in `wwwroot/js/command-palette.js` |
| Pages submitted to search engines | `wwwroot/sitemap.xml` |

To add a page, create a component with an `@page` route, a `<Seo>` block, and a `<PageHeader>`, then add it to `SiteInfo.Navigation` if it belongs in the menu, to `sitemap.xml`, and to the command palette.

## Deployment

Every push to `main` runs `.github/workflows/dotnet.yml` on a self-hosted Windows runner that also hosts IIS:

1. Build in Release, run the xUnit tests, and run the solver validation
2. Publish the web project
3. Back up the current deployment, stop the site and app pool, copy the new build, and start them again
4. Smoke-test `/`, `/projects`, `/heatsimulation`, and `/contact`; if any fails, restore the backup

The server needs the `samelhagdevSMTP` credentials as environment variables. Production sits behind an nginx reverse proxy; the security headers come from the app itself (see Program.cs). The workflow runs with read-only repository permissions and doesn't persist the checkout token on the runner.

## Spec-driven development

Features are designed with [Spec Kit](https://github.com/github/spec-kit). Each has a spec, plan, and task list under `specs/`, checked against `.specify/memory/constitution.md`.

| Spec | Feature | Status |
|---|---|---|
| `001-cfd-simulation-performance` | Typed-array, single-`ImageData` rendering | Shipped; solver since rewritten |
| `002-about-conveyor` | Conveyor-belt timeline on About | Superseded |
| `003-about-timeline-cleanup` | "Path So Far" timeline | Superseded |
| `004-contact-email-send` | MailKit contact form | Shipped |
| `005-home-page-prune-polish` | Home page hero and tech stack | Superseded by the current home page |
| `006-command-palette` | Ctrl/⌘K command palette | Shipped |
| `007-ide-theme` | Copper and black theme | Shipped, since revised (palette and type) |

## License

[GNU Affero General Public License v3.0](LICENSE).

## Contact

Sam Elhag, [samelhag.dev](https://samelhag.dev) · sami.eltaj.elhag@gmail.com · [GitHub](https://github.com/SamElhagDev) · [LinkedIn](https://www.linkedin.com/in/sam-elhag-b82312102/)
