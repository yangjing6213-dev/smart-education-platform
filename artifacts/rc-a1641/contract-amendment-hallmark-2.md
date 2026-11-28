# A1.641 Amendment HALLMARK-2: Preserve the Three OPPO License Text Files

- **Status:** Draft for owner approval. No .gitattributes change or license restaging is authorized until this exact amendment SHA is approved.
- **Parent:** A1.641 HALLMARK-1, owner-approved SHA-256 18B94E0C59CB85F36D73DB5928D1EC2A7C9CCDC60E7BA9A2429660FF44F17097.
- **Candidate:** isolated worktree artifacts/rc-a1641-site, HEAD 7548fc598d09ab401d9733838505a8b0e9ee7e56; HALLMARK-1 product changes and its plan/evidence paths are already staged, but no commit exists.
- **Purpose:** resolve the verified release blocker without changing the vendor license text. The three working files are each 3304 bytes with SHA-256 B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7. The existing *.txt text eol=lf rule normalized their staged blobs to 3271 bytes and SHA-256 C6E3694ABC6DEF8C69C1A3BF824ABBCF4B6545A8AD91DE102CF73E151D4DC1F7; those altered blobs have been unstaged, and the original working files remain intact.

## Exact write set

- **CREATE:** artifacts/rc-a1641/contract-amendment-hallmark-2.md and update the existing artifacts/rc-a1641/run/hallmark-result.json.
- **MODIFY:** .gitattributes, PLANS.md, and docs/exec-plans/active/project-completion.md.
- **INDEX ONLY:** stage the three existing OPPO license files at the exact paths below. Do not edit their working-tree bytes.
- No other source file, dependency, lockfile, database, package, account, credential, or path may be changed, staged, cleaned, or removed by this amendment.

## Exact attribute rules

Append these three rules to the end of the root .gitattributes, preserving its existing bytes and rules:

    "apps/admin-web/public/fonts/OPPO Sans 4.0 License Notice.txt" -text -eol whitespace=-blank-at-eol
    "apps/user-web/public/fonts/OPPO Sans 4.0 License Notice.txt" -text -eol whitespace=-blank-at-eol
    "packages/brand-assets/fonts/OPPO Sans 4.0 License Notice.txt" -text -eol whitespace=-blank-at-eol

These exact-path overrides prevent check-in/check-out line-ending conversion for the three supplied license copies and exempt only their existing trailing blanks from git diff --check. All other paths keep their current attributes and whitespace checks.

## Validation and release conditions

1. Verify git check-attr text eol whitespace -- <three paths> reports text: unset, eol: unset, and whitespace: -blank-at-eol for each exact path; verify a nearby .txt path still reports the existing general rule.
2. Stage only the three listed license paths. Compare each working file's byte count/SHA-256 with the index blob size and blob identity computed from the unfiltered working bytes; all must remain 3304 bytes and SHA-256 B013F80FA2FA6F6DB4A31B793676F787AF78263B568088A2D896E9D9B3E5FDE7.
3. Confirm each already-built Linux package contains the same 3304-byte license SHA, package manifests/tree hashes remain unchanged, and git diff --cached --check passes for the entire approved staged change set.
4. Audit staged and modified paths against HALLMARK-1 plus this amendment's exact union. Reuse the passing HALLMARK-1 Hallmark render, typecheck, lint, production builds, browser suites, packager tests and release matrix; do not rebuild, alter Mini source, upload a Mini Program package, or contact an AI provider.
5. Do not commit, push or deploy if any local gate fails. If all applicable gates and the candidate identity pass, the already-approved conditional GitHub/Tencent authorization applies. Tencent deployment must run from the HU Windows identity that owns the configured SSH key; do not read/copy the key or request it in chat. The Mini Program remains owner-reported version 1.0.4 published; this web-only amendment does not trigger another Mini upload.
