# Changelog

All notable changes to samelhag.dev. Versions follow [Semantic Versioning](https://semver.org/), read for a
website: a major version removes or renames URLs (or is a redesign), a minor version adds something visitors
can see, and a patch fixes something.

## 1.0.0 (2026-11-29)

The first versioned release. It covers the site as it stands after the audit overhaul, the security work,
and a code-quality pass, and it starts versioned releases with notes for every deploy.

### The site

- **Pages:** home, about (in prose, or as C# at `/about?view=model`), interests, projects, contact, and the
  heat transfer case study and live simulation.
- **Live simulation** (`/heatsimulation`): a Hess–Smith panel method (120 panels, Kutta condition) for the
  flow around a NACA 0012 airfoil and a finite-difference energy equation on a 560 × 240 grid, with sliders
  for diffusivity, airspeed, wall temperature, and angle of attack. Nusselt number, wall heat flux, and lift
  coefficient are measured from the solution.
- **Validated numbers:** Cl = 0.618 at 5° against about 0.60 for inviscid flow, and Nu within 0.5% of
  flat-plate theory at Pe = 100, checked on every build.
- **Projects:** the simulation, a Discord admin bot, a Discord voice database, and a Discord polls bot,
  each saying where it runs and whether its source is public.
- **Fast by default:** pages render as static HTML with enhanced navigation; only the contact form keeps a
  server connection open.
- **Contact form:** MailKit over STARTTLS with a decoy field, a minimum fill time, a per-visit cooldown,
  server-side validation, and a site-wide limit of 10 messages per 10 minutes.
- **Security headers:** a Content-Security-Policy with a per-request nonce, HSTS, `nosniff`, referrer,
  permissions, and frame policies; IIS's `X-Powered-By` header removed.
- **Accessibility:** skip link, a keyboard-operable mobile drawer, focus moved to each new page's heading,
  WCAG AA text contrast, and a still background for `prefers-reduced-motion`.

### Changed in this release

- **One list of pages:** `Data/SitePages.cs` drives the menu, the footer, the Ctrl/⌘K command palette, and
  `/sitemap.xml`, which is now generated instead of a static file. A test fails if a page is left out.
- **Theme colours in one place:** the canvas scripts read the CSS colour tokens instead of repeating them.
- **Simulation code split:** the solver is now `heat-physics.js`, shared by the browser and the validation
  script; `heatSimulation.js` only draws it.
- **Email pipeline:** sending is separated from the rules (`IMailSender`), the email settings are checked
  at startup, and the contact form's log messages are defined in one place and never include what a visitor typed.
- **Simpler startup:** `Program.cs` reads as a list of steps; the security headers and HEAD support live in `Hosting/`.

### Quality gates

- **Tests:** 49 xUnit tests, including the whole site run in memory: every page renders and answers HEAD,
  unknown paths get the 404 page, the security headers and nonce are present, and HTTP redirects to HTTPS.
- **Every build checks:** analyzer warnings (as errors), formatting, a JavaScript type check, the tests,
  and the solver validation.
- **Dependencies:** all NuGet versions in `Directory.Packages.props`, packages restricted to nuget.org, and
  Dependabot for NuGet, npm, and GitHub Actions.
- **Pull requests:** `main` takes changes only through pull requests, which must pass the CI checks. Checks run
  on GitHub-hosted runners, so code from a pull request never runs on the production server; workflow runs for
  outside contributors need approval.
- **Coverage:** tests report line and branch coverage, posted as a comment on each pull request.
- **Releases deploy:** publishing a GitHub Release (`vX.Y.Z`) builds and tests the tag on a GitHub-hosted runner,
  attaches the build to the release as `samelhag.dev-X.Y.Z.zip` (with a SHA-256), and deploys that exact file.
  Any earlier release can be redeployed by hand. The production server only downloads and verifies the zip;
  the backup, smoke test (now including `/sitemap.xml`), and automatic rollback are unchanged.
- **Workflow hardening:** every action pinned to a commit SHA, read-only tokens, and a `production`
  environment that only accepts `main` and release tags.
- **Layout:** the test project moved to `samelhag.dev.Tests/`, beside the web project, with the solver
  validation in `samelhag.dev.Tests/Simulation/`.
