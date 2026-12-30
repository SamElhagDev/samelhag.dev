<!--
SYNC IMPACT REPORT
==================
Version change: 1.1.0 → 2.0.0 (MAJOR: Principle 1 redefined from "everything Interactive Server"
  to static rendering with interactivity only where it is needed)

Modified principles:
  - Principle 1 (Blazor-First Architecture): Pages render statically with enhanced navigation;
    only the contact form is interactive. Client behaviour is plain scripts started by
    site-interop.js rather than IJSRuntime calls. Approved script list brought up to date.
  - Principle 2 (Performance by Default): Compression now refers to MapStaticAssets'
    precompressed assets; removed the reference to PERFORMANCE.md (deleted).
  - Principle 3 (Single Stellar Showcase): Routes corrected to /projects/heat-transfer and
    /heatsimulation; live statistics described as derived from the solution; numbers on these
    pages must come from the solver and be checked by samelhag.dev.Tests/Simulation/validate.cjs.
  - Principle 4 (Personal Authenticity): Page requirements match the site: About covers work,
    engineering, and outside interests; Contact has the form, email, and social links (no phone
    number or FAQ).
  - Principle 5 (Maintainability and Simplicity): Added the automated quality gates (analyzers
    as errors, formatting, tests, solver validation, JavaScript type check), the single page
    list in Data/SitePages.cs, pull requests into main, deploy-by-release, and the rule that
    pull request code never runs on the self-hosted runner.

Identity and stack: MudBlazor 9.x, no Bootstrap, IIS deployment by GitHub Actions instead of
  Azure, Aspire for local development only; mechanical and software engineer.

Added sections: none
Removed sections: none

Templates requiring updates:
  - .specify/templates/plan-template.md       ✅ no change required (generic)
  - .specify/templates/spec-template.md       ✅ no change required
  - .specify/templates/tasks-template.md      ✅ no change required
  - .claude/commands/*.md                     ✅ no change required

Deferred TODOs: none
-->

# Project Constitution: Sam Elhag Personal Portfolio

**Version:** 2.0.1
**Ratification Date:** 2026-02-19
**Last Amended:** 2026-12-30
**Status:** Active

---

## 1. Project Identity

**Project Name:** Sam Elhag Personal Portfolio Website (samelhag.dev)

**Mission:** Deliver a fast, honest personal site that presents Sam Elhag as a mechanical and
software engineer, shows one interactive engineering project in depth, and makes it easy for
visitors to learn about and contact him.

**Technology Stack:**

| Layer | Technology | Version / Notes |
|---|---|---|
| Runtime | .NET | 10 |
| UI Framework | Blazor Web App | Static server rendering with enhanced navigation; Interactive Server only where a page needs it (today, the contact form) |
| Component Library | MudBlazor | 9.x, the sole component library, loaded only on the contact page |
| Styling | Custom CSS | Design tokens in `wwwroot/app.css`, mirrored in `Components/Layout/SiteTheme.cs` |
| Math Rendering | KaTeX | Served from `wwwroot/lib/katex`, loaded only on pages with formulas |
| Local Orchestration | .NET Aspire | 13.x AppHost and service defaults (OpenTelemetry, health checks) |
| CI | GitHub Actions | `ci.yml` on GitHub-hosted runners for every pull request and push to `main` |
| Deployment Target | IIS | Published releases deployed by `deploy.yml` on a self-hosted Windows runner, behind nginx |

**Approved JavaScript Files (exhaustive list; others require an amendment):**

| File | Purpose |
|---|---|
| `wwwroot/js/site-interop.js` | Skip link, mobile drawer, focus after navigation, per-page setup (simulation, KaTeX, count-up figures), theme tokens for canvas code |
| `wwwroot/js/heat-physics.js` | NACA 0012 solver: panel-method flow and finite-difference heat transfer; no DOM, shared with Node validation |
| `wwwroot/js/heatSimulation.js` | Canvas rendering, controls, and statistics for the solver |
| `wwwroot/js/maze-background.js` | Decorative animated canvas background |
| `wwwroot/js/command-palette.js` | Ctrl/⌘K jump menu; entries come from the server |

**Primary Showcase Project:** NACA 0012 Airfoil Heat Transfer Simulation

**Site Pages:** the canonical list is `SitePages.All` in `samelhag.dev/Data/SitePages.cs`, which
drives the navigation, the command palette, and `/sitemap.xml`. A test fails if a routable page
is missing from it. The unlisted, `noindex` pages are `/not-found` and `/error`.

**Audience:** Recruiters, collaborators, engineers, and curious visitors who want to understand
Sam's background across mechanical engineering and software.

---

## 2. Core Principles

### Principle 1: Blazor-First Architecture

All pages MUST be Blazor components (`.razor` files). Pages MUST render statically (server-side
rendering with enhanced navigation) unless they need server interactivity, in which case they opt
in per page with `@rendermode InteractiveServer`; a global interactive render mode MUST NOT be
added. Client-side behaviour that Blazor cannot provide statically (canvas drawing, the drawer,
the command palette, KaTeX) MUST live in the approved JavaScript files listed in §1, as plain
scripts started by `site-interop.js`. New JavaScript files require a constitution amendment. No
third-party JavaScript UI frameworks (React, Vue, Angular, Alpine, htmx, etc.) are permitted.
MudBlazor MUST be the sole component library.

**Rationale:** Static rendering keeps reading the site cheap: no server connection is held open
for a visitor who only reads. The stack (.NET 10, Blazor, MudBlazor) is a deliberate signal of
Sam's expertise in the Microsoft ecosystem, and keeping the script list explicit prevents scope
creep.

### Principle 2: Performance by Default

Every page MUST achieve:
- First Contentful Paint (FCP) ≤ 1.5 s on a mid-range device over a simulated 4G connection
- Time to Interactive (TTI) ≤ 2.0 s under the same conditions
- (Both measured via Lighthouse or WebPageTest)

Static assets MUST be served through `MapStaticAssets`, which provides precompressed (Brotli and
Gzip) fingerprinted files with long-lived cache headers. The maze background MUST be throttled
to at most 30 fps, MUST keep its particle count at or below 100, MUST paint a single still frame
for `prefers-reduced-motion`, and MUST hold still on the simulation page. The heat transfer
simulation MUST draw through `requestAnimationFrame` (so it pauses when the tab is hidden), MUST
budget its solver time per frame, and MUST stop when its canvas leaves the page. Images MUST use
lazy loading and `async` decoding where they are below the fold.

**Rationale:** A portfolio that loads slowly or janks reflects poorly on the engineer it
represents. Performance is a feature, not an afterthought.

### Principle 3: Single Stellar Showcase

The site MUST feature exactly one primary project showcase: the **NACA 0012 Airfoil Heat
Transfer Simulation**, presented across two pages:

1. **Case study** (`/projects/heat-transfer`): narrative depth:
   - Why it was built and how it works
   - How close it gets to reference results, and the decisions behind it
   - What the first version got wrong

2. **Live simulation** (`/heatsimulation`): interactive demonstration:
   - Live canvas simulation with real-time controls
   - Sliders for thermal diffusivity, airspeed, surface temperature, and angle of attack
   - Live statistics derived from the current solution (e.g. Nusselt number, wall heat flux,
     lift coefficient, Péclet and Reynolds numbers)
   - The governing equations, rendered with KaTeX, and what the model simplifies

Every number these pages quote about the solver MUST come from the solver and MUST be checked
by `samelhag.dev.Tests/Simulation/validate.cjs`, which runs in CI.

Additional projects MAY appear as secondary cards on `/projects` but MUST NOT be given their own
dedicated showcase pages without a constitution amendment.

**Rationale:** One project presented with both narrative depth and live interactivity is more
compelling than a shallow grid of many. The two pages show engineering understanding and
front-end craft together, and validated numbers keep the claims honest.

### Principle 4: Personal Authenticity

All copy, biography, and project descriptions MUST reflect Sam's actual background, skills, and
experience, written in the first person. Placeholder or generic content MUST NOT appear in
production builds. The About page MUST cover his work, his engineering background, and his
interests outside work. Contact information MUST be accurate and up to date. The Contact page
MUST provide a working contact form, a direct email address, and social links (GitHub,
LinkedIn). Projects MUST state where they run and whether their source is public.

**Rationale:** A portfolio is a personal statement. Inauthentic or generic content erodes trust
and fails the site's core purpose.

### Principle 5: Maintainability and Simplicity

Components MUST be kept small and single-purpose. Standard pages MUST NOT exceed 300 lines of
Razor markup; logic beyond that SHOULD move to code-behind (`.razor.cs`) files or services.
**Exception:** the simulation and case-study pages MAY extend to 450 lines because of their
mathematical content and inline controls. Dead code and commented-out blocks MUST NOT exist on
`main`. Dependencies MUST be kept minimal; a new NuGet package requires justification in the PR
description, and its version belongs in `Directory.Packages.props`. Each fact about the site
(a page, a link, a colour, a package version) SHOULD be defined in one place and derived
everywhere else.

Every change MUST reach `main` through a pull request that passes the CI quality gates: a Release
build with analyzer warnings treated as errors, `dotnet format --verify-no-changes`, the JavaScript
type check (`npm run typecheck`), the xUnit tests (with coverage reported on the pull request), and
the solver validation. Deploys happen only by publishing a versioned GitHub Release (SemVer, with
its notes in `CHANGELOG.md`), which `release-draft.yml` drafts when the version merges but never publishes. Pull request code MUST NOT run on the self-hosted deploy runner:
pull request workflows run on GitHub-hosted runners with the `pull_request` trigger, and
`pull_request_target` MUST NOT be used. The codebase MUST remain
buildable and runnable from a clean clone with a single command:

```
dotnet run --project samelhag.dev.AppHost
```

(`dotnet run --project samelhag.dev` also runs the site, without the Aspire dashboard.)

**Rationale:** A personal site is maintained by one person. Complexity accumulates quickly; this
principle protects long-term velocity and keeps the codebase a positive example when shown to
others.

---

## 3. Governance

### Amendment Procedure

1. Open a GitHub issue titled `[Constitution] <summary of proposed change>`.
2. Describe the motivation, the exact text change, and which principle(s) are affected.
3. Self-review using the Sync Impact Report checklist (see below).
4. Update the **Version** per the versioning policy below.
5. Update **Last Amended** to the date of merge (ISO format: YYYY-MM-DD).
6. Update all dependent templates listed below if principles changed.
7. Merge with a commit message following the pattern:
   `docs: amend constitution to vX.Y.Z (<short rationale>)`

### Versioning Policy

| Change Type | Version Bump |
|---|---|
| Principle removed or fundamentally redefined | MAJOR |
| New principle, new mandatory section, or materially expanded guidance added | MINOR |
| Wording clarification, typo fix, non-semantic refinement | PATCH |

### Compliance Review

Each feature specification (`spec.md`) and implementation plan (`plan.md`) produced by Spec Kit
MUST include a "Constitution Compliance" section that maps every principle to either a confirmed
compliance statement or an explicit exception with justification. Exceptions require owner
approval before implementation proceeds.

### Dependent Templates

The following templates MUST be kept consistent with this constitution:

| Template | Path | Governs |
|---|---|---|
| Plan Template | `.specify/templates/plan-template.md` | Design decisions, constitution check |
| Spec Template | `.specify/templates/spec-template.md` | Requirements scope and constraints |
| Tasks Template | `.specify/templates/tasks-template.md` | Task types and principle-driven tasks |
| Command files | `.claude/commands/speckit.*.md` | Agent workflow instructions |

---

## 4. Non-Goals (Explicit Exclusions)

The following are explicitly out of scope and MUST NOT be introduced without a constitution
amendment:

- E-commerce or payment flows of any kind
- User authentication, accounts, or session management
- CMS or database-backed content (all content is code: `.razor` files and `Data/*.cs`)
- Server-side API backends beyond Blazor's built-in endpoints and small generated routes such
  as `/sitemap.xml`
- Multiple language (i18n) or locale support
- Additional JavaScript UI frameworks or component libraries beyond those in §1
- Additional primary showcase projects (only one allowed: NACA 0012)

---

## 5. Revision History

| Version | Date | Author | Summary |
|---|---|---|---|
| 1.0.0 | 2026-02-19 | Sam Elhag | Initial ratification |
| 1.1.0 | 2026-02-20 | Sam Elhag | Named NACA 0012 showcase; listed approved JS modules; clarified Blazor render mode and build command; added Bootstrap and KaTeX to stack; relaxed line-limit for simulation pages |
| 2.0.0 | 2026-11-29 | Sam Elhag | Static rendering by default; approved scripts, routes, stack, and deployment brought in line with the site; About and Contact requirements match the current pages; solver numbers must be validated; CI quality gates, pull requests, and deploy-by-release added |
| 2.0.1 | 2026-12-30 | Sam Elhag | KaTeX is served from the site instead of jsDelivr |
