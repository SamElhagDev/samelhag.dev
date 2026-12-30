# Changelog

All notable changes to samelhag.dev. Versions follow [Semantic Versioning](https://semver.org/), read for a
website: a major version removes or renames URLs (or is a redesign), a minor version adds something visitors
can see, and a patch fixes something.

## 2.0.2 (2026-12-30)

Fixes to the contact form, the simulation's controls, and the background, and safer deployments.

### Fixed

- **Contact form:** double-clicking Send no longer sends the message twice.
- **Contact form:** the fields wait until the form is ready, so text typed while the page loads is no longer lost.
- **Contact form:** a mistyped address such as `jane@example..com` is pointed out in the field, instead of failing with a
  general error after sending.
- **The simulation's controls** keep showing the values in use when a link leads back to the same page.
- **The background** no longer disappears when a link leads to the simulation page, when the window is resized there, or
  after following links with reduced motion turned on.

### Security

- The site recognizes HTTPS behind its reverse proxy, so the anti-forgery cookie is marked `Secure`, and it sends the same
  HSTS policy as the proxy.

### Deployment

- The automatic rollback works when the app pool is already stopped, and also runs when a deploy is cancelled or times out.
- `ReverseProxyAddress` names the proxy's IP address when it runs on another machine.

## 2.0.1 (2026-12-30)

A faster first visit, with fonts and formulas now served from the site itself, and fixes to the formulas and the contact form.

### Changed

- **Fonts and KaTeX are served from samelhag.dev** instead of Google Fonts and jsDelivr, so reading the site no longer
  contacts either one. The Content-Security-Policy now allows scripts, styles, and fonts from the site only.
- **Faster first visit:** only the contact page loads MudBlazor's stylesheet and script now, about 134 KB less on every
  other page, and the contact page gets them in their smaller compressed form.
- **The simulation rests** while it is off screen, and stops redrawing while it is paused.
- **The simulation on phones:** touching the canvas shows the temperature there, and the sliders are easier to grab.
- **The background** draws its maze once and reuses it, instead of redrawing every line in every frame.
- **Contact form:** the cursor goes to the first field that needs fixing, and sending gives up after 30 seconds if the mail
  server does not answer.
- **Enter** sends the contact form from any field but the message.
- **Search (Ctrl+K)** tells screen readers which result is selected.
- Search engine descriptions on the project pages fit the length search engines show.
- **www.samelhag.dev** redirects to samelhag.dev, keeping the path, instead of serving a second copy of the site.

### Fixed

- Links and buttons show an outline again when you reach them with the keyboard; MudBlazor's styles had been hiding it.
- Copy email address (Ctrl+K) shows the address if the browser refuses to copy, instead of saying it was copied.
- Formulas no longer appear twice on the simulation page when you reach it from another page with formulas.
- The contact form's notifications appear below the header instead of partly behind it.

### Security

- **`/.well-known/security.txt`** says where to report a vulnerability.
- **CodeQL** scans the C#, the JavaScript, and the workflows on every pull request, every merge, and once a week.

### Deployment

- A deploy empties the site folder after backing it up, so files removed from the repository no longer stay on the
  server. It lists the files it drops.
- The check after a deploy also loads the stylesheets, a font, and KaTeX.
- The .NET SDK is pinned to 10.0 in `global.json`, and CI checks that the site's KaTeX copy matches `package.json`.

### Removed

- An unused profile photo, unused styles, and an unused Entity Framework tool manifest.

### Dependencies

- KaTeX 0.19.5, and the tests moved from xunit 2.9.3 to xunit v3 4.0.4.
- Dropped Microsoft.Extensions.Http.Resilience and ServiceDiscovery, which the site never used, and the MessagePack pin in
  the AppHost, since the version Aspire asks for has no known vulnerability.

## 2.0.0 (2026-12-29)

A redesign that brings the site in line with [bytecraft.us](https://bytecraft.us), and security updates. No URL changes.

### Design

- **Color:** the accent is now the bright copper that bytecraft.us and this site's own share image use, and cream
  panels join the dark surfaces.
- **Layout:** a compact floating header with a reading-progress line, section labels in a column beside their content,
  hairline rules, square corners, and lighter, larger headings.
- **At a glance:** the home page opens with a short summary card, and the contact page lists its links the same way.
- **Background:** the same maze and motion, with square nodes and a fine grain behind it.
- **Years of experience** are counted from a start date, so the figure stays current on the home and About pages. On
  the home page it counts up when it comes into view.

### Fixed

- Links in running text are copper and underlined again; MudBlazor's styles had been overriding them.
- The footer says all rights reserved, matching `LICENSE` since 1.0.1, instead of AGPL-3.0.
- The simulation's sliders line up with each other, and the About page lines up with the other pages.

### Security

- **KaTeX 0.16.9 to 0.19.1.** The old version, loaded from a CDN on the two pages with formulas, has six published
  advisories, the latest [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7). The formulas are
  all written into the pages, so visitors could not supply one.
- **MailKit 5.1.1 to 5.2.1**, with MimeKit.Core 5.2.1. Among other fixes, a mail server can no longer pass a login
  without proving its identity.
- **Contact form:** only the address itself goes into the Reply-To header. A display name typed into the email field
  could carry encoded line breaks past validation.

### Dependencies

- MudBlazor 9.17.0, MessagePack 4.1.2 (AppHost), bunit 2.16.3, ReportGenerator 5.6.4, and TypeScript 7.1.2.

## 1.0.6 (2026-12-26)

A new tagline and a dependency fix.

### Changed

- **Tagline** is now "Software Engineer".

### Security

- **YamlDotNet pinned to 18.1.2** in the AppHost. Aspire brought in 18.1.0, which has a high severity advisory
  ([GHSA-r5w3-c3gf-w53h](https://github.com/advisories/GHSA-r5w3-c3gf-w53h)) and made restore fail, since
  warnings are errors. The AppHost only runs locally, so the live site was not affected.

## 1.0.5 (2026-12-21)

Dependency updates only. Nothing visitors see changes.

### Dependencies

- **Web app:** MailKit 5.0.0 to 5.1.1, MudBlazor 9.14.0 to 9.16.0.
- **Telemetry:** OpenTelemetry packages 1.21.0 to 1.22.0.
- **Aspire AppHost:** MessagePack 3.1.12 to 4.1.1. The AppHost builds and the dashboard starts with it.
- **Tests:** Microsoft.AspNetCore.Mvc.Testing 10.0.16, Microsoft.Extensions.TimeProvider.Testing 11.1.0,
  Microsoft.NET.Test.Sdk 18.13.0, xunit.runner.visualstudio 4.0.2.
- **Tooling:** ReportGenerator 5.6.3, and actions/setup-node 7.2.0 in CI.

## 1.0.4 (2026-12-20)

Dependency fix only. Nothing visitors see changes.

### Security

- **Microsoft.Extensions.Validation pinned to 10.0.16** in the test project. bunit brought in 10.0.13, which has a
  high severity advisory ([GHSA-rqwp-67g9-2w53](https://github.com/advisories/GHSA-rqwp-67g9-2w53)) and made
  restore fail, since warnings are errors.

## 1.0.3 (2026-11-29)

Test coverage only. Nothing visitors see changes.

### Tests

- **Coverage up from 79.6% to 98.4% of lines** (branches from 73.1% to 90.8%), with 73 tests instead of 49.
- **Contact form:** bUnit now renders the page and checks the client-side rules: required fields and the email
  format, the decoy field (dropped, but shown as sent), the minimum fill time, the 30-second cooldown and the
  limit of three messages per visit, a full site-wide window, a failed send, and the disabled button while
  sending. Logging is checked too, so nothing the visitor typed reaches the logs.
- **SMTP:** the sender refuses to authenticate or send over a server that doesn't offer STARTTLS, and fails
  cleanly when the server can't be reached.
- **Error page and icons:** the request ID shown on the error page (from the current trace or the request), and
  decorative vs. titled icons.
- **Service defaults:** `/health` and `/alive` answer in Development and stay unmapped in Production, and the
  site starts with an OTLP exporter configured.
- **Email service logs** are checked at each outcome (sent, rate limited) for the visitor's details.

## 1.0.2 (2026-11-29)

Release tooling only. Nothing visitors see changes.

### Releases

- **Drafted automatically:** when a release pull request merges, `release-draft.yml` drafts the GitHub
  Release from `<Version>` in `Directory.Build.props` and this file's newest entry, on the merged commit.
  Publishing the draft is still the step that deploys.

### Coverage

- **Coverage after merge:** pull requests now also get a coverage comment for the commit that landed on
  `main`, for every merge style (merge commit, squash, or rebase), compared with `main` before the merge.
- **Compared with main:** the coverage comment on an open pull request shows the change against the latest
  coverage of `main`.

## 1.0.1 (2026-11-29)

Dependency updates, a leaner deploy, and a new license. Nothing visitors see changes.

### License

- **All rights reserved.** The repository is no longer under the GNU AGPL v3.0: the code, page text, images,
  and design may be read but not copied, modified, or reused without written permission (see `LICENSE`).
  Version 1.0.0 stays under the AGPL for anyone who obtained it under that license.

### Security and dependencies

- **MailKit 5.0:** the contact form's email library now uses `MimeKit.Core` and no longer depends on
  BouncyCastle, so the cryptography stack it pulled in (and the `System.Security.Cryptography.Pkcs` pin that
  patched it) is gone. The SMTP code needed one `using` for the new send API.
- **Updated:** MudBlazor 9.14, OpenTelemetry 1.21, Microsoft.Extensions.Http.Resilience and ServiceDiscovery
  10.11.1, Microsoft.NET.Test.Sdk 18.12, coverlet 10.1.1, xunit runner 4.0.1, ReportGenerator 5.6.1, and
  TypeScript 7.0 for the JavaScript type check.
- **Scanned:** no known vulnerabilities in any NuGet package (including transitive ones) or npm package.
- **Dependabot alerts and security updates** are now on. Weekly updates arrive as one grouped pull request per
  ecosystem, and major versions of packages tied to the .NET version are skipped.

### Releases and deployment

- **Releases carry only the source archives.** The build goes from the package job to the deploy job as a
  workflow artifact of the run, checked against its SHA-256, instead of being attached to the release.
- **Leaner packaging:** the package job publishes the tag without building and testing it a second time,
  since the same commit already passed the required CI check on `main`. The workflow no longer needs write
  access to the repository.
- **CI** caches npm downloads.
- **Merge styles:** pull requests can be merged with a merge commit, squash, or rebase (previously squash only).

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
- **Releases deploy:** publishing a GitHub Release (`vX.Y.Z`) builds and tests the tag on a GitHub-hosted runner
  and deploys that build, checked against its SHA-256. Any earlier release can be redeployed by hand. The
  production server only downloads and verifies the build;
  the backup, smoke test (now including `/sitemap.xml`), and automatic rollback are unchanged.
- **Workflow hardening:** every action pinned to a commit SHA, read-only tokens, and a `production`
  environment that only accepts `main` and release tags.
- **Layout:** the test project moved to `samelhag.dev.Tests/`, beside the web project, with the solver
  validation in `samelhag.dev.Tests/Simulation/`.
