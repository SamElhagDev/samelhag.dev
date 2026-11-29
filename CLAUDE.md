# samelhag.dev

Personal site of Sam Elhag. .NET 10 Blazor Web App, deployed to IIS by `.github/workflows/dotnet.yml`.

## Commands

```bash
dotnet build samelhag.dev.slnx
dotnet test samelhag.dev.slnx              # xUnit: rate limiter, project catalog
node tests/simulation/validate.cjs         # solver vs. the reference numbers quoted on the site (~15 s)
dotnet run --project samelhag.dev          # http://localhost:5264
dotnet run --project samelhag.dev.AppHost  # same site plus the Aspire dashboard
```

## How the site is put together

- **Pages render statically** (prerendered HTML, enhanced navigation between pages). The only interactive
  component is `Components/Pages/Contact.razor` (`@rendermode InteractiveServer`), which also hosts the
  MudBlazor popover and snackbar providers. Don't add a global render mode back.
- **Client behaviour lives in `wwwroot/js`**:
  - `site-interop.js`: skip link, mobile drawer, focus on the new page's `h1` after navigation, and per-page setup on
    first load and on Blazor's `enhancedload` (starts the simulation, typesets KaTeX).
  - `heatSimulation.js`: panel-method flow + finite-difference heat solver. The physics functions are exported
    for Node, which is how `tests/simulation/validate.cjs` runs them. It binds to element ids in
    `Components/Pages/HeatTransfer.razor`; keep those ids stable.
  - `maze-background.js`: decorative canvas behind every page; holds still on the simulation page.
  - `command-palette.js`: Ctrl/⌘K palette. Its `ACTIONS` list is hard-coded, so update it when pages change.
- **Content is code**: identity and links in `Data/SiteInfo.cs`, projects in `Data/Projects.cs`, copy in the `.razor` files.
- **Theme in two places**: CSS custom properties in `wwwroot/app.css` and `Components/Layout/SiteTheme.cs`
  (for MudBlazor). Change both together. Copper text uses `--bc-accent-light`; `--bc-accent-deep` is too dark for text.

## Rules

- **Numbers on the simulation pages must come from the solver.** If you change `heatSimulation.js`, rerun
  `tests/simulation/validate.cjs` and update the figures on `/heatsimulation`, `/projects/heat-transfer`, and
  in `Data/Projects.cs` if they move.
- **Contact form:** keep the decoy field, timing checks, and per-visit cooldown in `Contact.razor`, and the
  server-side validation plus `ContactRateLimiter` in `EmailService` (the enforcement point, since a Blazor
  circuit can be driven directly). Every message goes out through one SMTP account. Don't log visitors' email addresses.
- **CSP:** `Program.cs` sends a Content-Security-Policy with a per-request nonce (`Services/CspNonce.cs`).
  Inline scripts need `nonce="@Nonce"` (see `App.razor`); new third-party script or font hosts must be added to the policy.
- **Copy:** first person, specific, no filler. Don't add claims about Sam that aren't already on the site or in his repositories.
- Secrets (`samelhagdevSMTP:Username` / `Password`) come from user secrets locally and environment variables in production. Never commit them.

## Spec Kit

Features are specced under `specs/` with the `/speckit.*` commands. `.specify/scripts/powershell/update-agent-context.ps1`
can append to this file; keep anything it adds accurate or remove it.
