# A1.641 Amendment HALLMARK-1: User Website Hallmark Polish and Rendered Review

- **Status:** Draft for owner approval. No renderer installation or product/style/package-source change is authorized until this exact amendment SHA is approved.
- **Candidate:** isolated worktree `artifacts/rc-a1641-site`, HEAD `7548fc598d09ab401d9733838505a8b0e9ee7e56` before this amendment's plan/evidence updates.
- **Base-contract identity:** the plan records `artifacts/rc-a1641/contract.md` as `15242F5ADA1EBEAC0649F2671571478A169BAA53FC412D0A3869647D62949CB2`; the current candidate file hashes to `77FCC4B59D3A962EAB017D426023DBF47BE16B0C928CE42AA16851D01C2298AF`. The cause of the discrepancy is unknown. This amendment binds only the currently observed candidate file SHA `77FCC...`; owner approval of this amendment acknowledges that exact continuation baseline and does not assert which bytes were present when the earlier approval was given. The original contract and its earlier recorded value remain preserved.
- **Earlier FONT amendments:** FONT-1 `FC8A4F26C8B109FDD3285D61A0AA45B947881BEDF961D75E4C425817D32CA6AB`; FONT-2 `D8E585D194191C968ED81636B2598F8ACB766D57165F02C4396462CE33233F53` (owner-approved). FONT-2 local build, browser, package regression and package manifest checks are recorded separately in the A1.641 plan and `run/font2-result.json`.

## Purpose and evidence

The owner asks to fix the existing Hallmark findings in the public user website, run the missing rendered review, and use Hallmark to polish the website. This amendment is limited to the shared user-web stylesheet and the package allow-list needed to create fresh local release packages. It does not redesign admin-web or change Mini Program source.

The pre-change static scan is `artifacts/rc-a1641/run/hallmark-static-current.log`, SHA-256 `80CBCFEC96F2F110505838BCE0ED2E715F7176DE6068B41A57D7345147199EAB`. It reports 171 FAIL, 122 REFLEX and 11 WARN in `apps/user-web/src/styles/user-web.css`:

- FAIL: one missing Hallmark stamp; one `overflow-x: hidden`; 149 color/font literals outside the token block; two label/capitalization findings; 18 pure-white findings.
- REFLEX: 95 spacing-scale findings; one missing active state; 26 pure-white findings.
- WARN: four accent stripes; one contrast result of 4.31:1; one unbalanced display-heading finding; four repeated container recipes; one border/shadow finding.

The previous rendered Hallmark check was `NOT_RUN` because no Puppeteer package was found. On 2026-11-28 the official Puppeteer docs report `puppeteer-core` 25.19.0 and state it does not download Chrome. Hallmark's local renderer accepts `HALLMARK_PUPPETEER` and `CHROME_PATH`, so the proposed isolated install can use the already installed Edge executable without downloading a browser. Sources: https://pptr.dev/CHANGELOG, https://pptr.dev/guides/installation.

## Exact write set

- **CREATE:** this amendment; `artifacts/rc-a1641/run/font2-result.json` if absent; `artifacts/rc-a1641/run/hallmark-result.json`.
- **MODIFY:** `apps/user-web/src/styles/user-web.css`; `scripts/package-next-standalone.mjs`; `scripts/package-next-standalone.test.mjs`; `PLANS.md`; `docs/exec-plans/active/project-completion.md`.
- **GENERATED, local evidence only:** `artifacts/rc-a1641/run/hallmark-renderer/**`; `artifacts/rc-a1641/run/hallmark-npm-cache/**`; `artifacts/rc-a1641/run/hallmark-review/**`; `artifacts/rc-a1641/run/site-packages-hallmark/user-web/**`; `artifacts/rc-a1641/run/site-packages-hallmark/admin-web/**`; the existing contract-approved Next and API validation outputs for this candidate.
- No other tracked or untracked path may be created, edited, moved, removed, staged or cleaned by this amendment. Preserve the pre-existing `artifacts/rc-a1641/run/site-packages/**` packages and the candidate root `.hallmark` directory.

## Hallmark treatment

- Use Hallmark v2.0.0 in local **polish** mode with a modern-minimal direction. Preserve the existing green identity, OPPO Sans 4.0, content, facts, photographs, routes, page structure, navigation, responsive controls, authentication and API behavior. Do not add claims, testimonials, metrics, imagery or external requests.
- Review the shared user-web stylesheet, the visitor home, institution, day-flow and login pages, plus existing synthetic parent/staff account screens. Render desktop 1440px and mobile 390px widths. Run the full Hallmark static/render checks before and after; keep Hallmark's `.hallmark` reports and screenshots only under the run-scoped review directory by scanning a byte-verified source snapshot there.
- Fix every Hallmark Floor FAIL. Each REFLEX must be fixed or receive a concrete, visible, scope-specific waiver in the Hallmark stamp. Confirm or dismiss each WARN with a short evidence-based reason. Do not lower thresholds, omit files, weaken contrast/accessibility, delete content or disable gates.
- Remove horizontal-overflow suppression only after fixing the cause and verifying there is no horizontal overflow at desktop/mobile widths. Replace repeated color/font literals with named tokens while keeping the rendered green brand and OPPO Sans. Meet applicable text contrast, add a visible active state, and record any spacing exception only when required by a verified interaction layout.
- Preserve all prior links, controls and handlers; the Hallmark kept scan must retain the existing visitor navigation (4/4 links, 2/2 handlers) and the current login navigation behavior.

## Isolated renderer and local verification

After this amendment is approved:

1. Install exactly `puppeteer-core@25.19.0` with scripts disabled, no package/lockfile writes and npm cache redirected to the authorized run folder. Resolve it through Hallmark's `HALLMARK_PUPPETEER` hook and use the already installed Edge executable with `CHROME_PATH`; verify both paths and versions before launching. Do not install full `puppeteer` and do not download a browser. If Edge cannot launch or the renderer selects a different browser, stop and record the failure.
2. Start only the existing user-web candidate on loopback. Verify the test page requests remain loopback/local and that there are no external requests. Capture before/after Hallmark screenshots for the stated routes/viewports into `artifacts/rc-a1641/run/hallmark-review/**`; retain the current static report without modification.
3. Extend the existing opt-in standalone packager guard only for the exact additional destinations `artifacts/rc-a1641/run/site-packages-hallmark/user-web` and `.../admin-web`. Add focused tests for those two exact destinations and rejection of any other nested destination. Preserve all existing source/link/private-path/size/hash checks and existing-package refusal.
4. Run Hallmark after/kept/rendered review; user/admin Next typecheck and lint; both production builds; user browser suite (2 tests); admin browser suite (13 tests); packaging tests; fresh user/admin website packages at the exact paths above; package file/link/hash and OPPO font/license checks; `git diff --check`; and a full exact-write-set audit. Bind all results and candidate identity to `hallmark-result.json`.
5. Treat the user's Mini Program statement as `OWNER_REPORTED`: version 1.0.4 has passed review and been formally published. This amendment makes no Mini source change and creates no newer Mini candidate, so it does not upload/re-submit the already published 1.0.4 or invent a version bump. A future Mini code change requires its own versioned candidate and release gate.

## Release conditions and stop rules

- Do not push or deploy until all applicable local gates above are PASS, the candidate/base-contract discrepancy is reconciled in the plan against the owner-approved actual SHA `77FCC...`, and candidate, commit, package manifests and Tencent deployment receipt identify the same source.
- Once those conditions pass, use the existing owner authorization for the configured GitHub branch and Tencent Cloud website. Do not create a remote, PR or paid resource. If any gate or identity check fails, stop before remote writes.
- The Mini Program is already reported published at 1.0.4; no Mini upload is part of this web-only amendment. Do not access production credentials, real child data or the production database, and do not call an AI model/provider.
