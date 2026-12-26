# 55. Security review and CI gates

Imagine someone changes one SQL query and forgets to restrict tickets to their owner. The regular success test still passes: Alice can read her own ticket. But Bob can now read Alice's ticket too. What should stop that change **before it ships**?

A **security review** asks which protections can fail. A **gate** is a check whose failure prevents the next step of delivery. We build a small gate for the Support Desk services, then run it as the first stage of the capstone's release check.

## 55.1 Start with a threat, not a scanner

A *threat* is a plausible way something could go wrong. Our review asks four concrete questions:

1. Can a person without a verified identity use a protected service?
2. Can an authenticated user access a different owner's ticket or supply a forbidden field?
3. Can a normal user act as an administrator, or can a stale status update overwrite another change?
4. Can a public response reveal `internalNote` or an owner-only response reveal `ownerId`?

For each question, write an observable rule. For example, Bob reading ticket 10 should return `not_found`, and the repository should be unchanged. A green successful-owner test is not enough.

The services from [Chapter 51](../51-support-desk-crud/README.md) and [Chapter 52](../52-administrative-workflows/README.md) already implement these policies. [Chapter 54](../54-integration-and-negative-case-tests/README.md) supplies a fresh in-memory repository. Here we turn some of those protections into a check that blocks a release.

## 55.2 Run the local security gate

From this chapter directory, with Node.js 22 or newer:

```sh
node gate.mjs
```

The gate invokes `node --test security.test.mjs` and `node check.mjs`. It stops with a nonzero status if either command fails. It does not install dependencies or make network requests. The review checks six boundaries using a fresh repository for each scenario: identity, object ownership, accepted input fields, administrative permission, public response fields and stale-write refusal.

Read [review.mjs](./review.mjs) from top to bottom. It calls the real Chapter 51–52 services and compares snapshots after denied writes. Its principals are already verified, so sessions, HTTP and SQL are outside this gate.

Now run the unsafe candidate:

```sh
node check.mjs unsafe-unscoped.mjs
```

Expect **exit code 1**, with `cross-owner read must be denied`. [unsafe-unscoped.mjs](./unsafe-unscoped.mjs) changes only the repository's owner-scoped read method so it ignores the caller's owner ID. Ordinary reads still succeed, so a happy-path test would let it through. Check the message as well as the exit code: an import error also exits 1, but it detects nothing.

## 55.3 What a continuous integration gate does

**Continuous integration (CI)** means regularly checking combined changes with repeatable commands. A useful gate has a defined input, a reproducible command, a clear pass/fail rule and an owner who investigates failures.

`gate.mjs` uses `spawnSync` with the current Node.js executable. Each stage prints its own output, so you can see which assertion failed, and the first failure stops the run.

A real service needs more stages. Each one answers a different question:

| Stage | What it tells you | What it cannot tell you |
| --- | --- | --- |
| `node gate.mjs` | Selected service-level security invariants | Real sessions, SQL, HTTP or all possible attacks |
| `npm ci` on a project with a committed lockfile | Installation matches a locked dependency tree | That installed code is safe |
| `npm audit --audit-level=high` | Registry-reported known advisories meeting the chosen exit threshold | Unknown bugs, unsafe application logic, or every supply-chain attack |
| Disposable Fastify/PostgreSQL integration tests | HTTP and database behavior on the tested environment | Production behavior in all environments |
| Human diff and secret review | Context about configuration, data handling and accidental disclosure | Guaranteed detection of all secrets or design flaws |

`npm ci` requires a lockfile and fails rather than silently updating a mismatched lock. `npm audit` needs registry access and known advisories; a network failure is not a clean audit. Do not run `npm audit fix --force` as an unattended response to a report. Read the advisory, affected dependency path and upgrade tradeoffs first. This chapter has no third-party dependencies, so its own gate runs neither command. The capstone gate below runs both.

### Run the capstone release gate

From this chapter's directory, use Node.js 22 or newer, Bash, Docker Compose and access to the npm registry. Free loopback ports 55486 and 16386 first.

```sh
(
  set -e
  cd ../../capstone
  npm run verify:release
)
```

The block returns to this chapter’s directory when the gate finishes.

[The gate](../../capstone/release-gate.sh) runs the offline checks, installs the capstone from its lockfile, audits the dependency tree at a `high` failure threshold, and runs the capstone HTTP and recovery tests. It creates a fresh Compose project with a temporary database password. Cleanup runs even if a check fails. The gate prints `PASS` after it removes the project, its volumes and any temporary network override. When Docker has exhausted its default address pools, you can set `CAPSTONE_RELEASE_SUBNET` to an unused IPv4 CIDR for this run.

The HTTP tests repeat this chapter's questions with real sessions. Missing and expired sessions get 401, a forged role header gets 403, and a stale update gets 409. After each refusal, the stored ticket must be unchanged. A registry error during the audit fails the gate, because an audit that did not run is not a pass.

The [example GitHub Actions workflow](../../.github/workflows/capstone-release.yml) calls the same command on a disposable Ubuntu runner. It starts manually, grants read-only repository access and pins both actions to commit SHAs. Once the workflow is present on the default branch, use the Actions tab to run **Capstone release check**. To make it a real gate, trigger it on pull requests and require it in the branch protection rules. [GitHub's manual execution guide](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

## 55.4 Check secrets and untrusted input at the boundary

A configuration secret should come from an appropriate runtime secret source, not from a committed `.env` file, an example bearer token or a debug log. Review changed files for keys, database credentials and generated artifacts **before** publishing. If a real secret is exposed, revoke or rotate it first; deleting a line in a later commit does not make earlier copies harmless. A secret scanner, such as GitHub's push protection, blocks known token formats before they land. It misses unusual ones, so reading the diff still matters.

Treat request bodies and headers as *untrusted input*. The owner must come from a verified server-side identity. An `x-user-role: admin` header cannot grant a role. Validation rejects unexpected fields, while authorization decides who may act.

## 55.5 Practice and review

Complete the [independent lab](./lab.md) before reading the [explained solution](./solution.md). The lab adds a test to `security.test.mjs` in a scratch copy, records a deliberate failure and asks you to describe the evidence you collected.

**Recap:** a useful gate protects a precise rule, fails for the right reason, and treats a check that could not run as a failure.

[Previous chapter](../54-integration-and-negative-case-tests/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../56-redis-data-structures-and-clients/README.md)

## Further reading

- [OWASP Application Security Verification Standard](https://owasp.org/www-project-application-security-verification-standard/): a longer list of testable security requirements.
- [npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/) and [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/): exit codes and thresholds.
- [GitHub Actions secure use](https://docs.github.com/en/actions/reference/security/secure-use): permissions, pinned actions and untrusted input.
- [GitHub push protection](https://docs.github.com/en/code-security/concepts/secret-security/about-push-protection): blocking known secret formats.

[Verification record](../../docs/verification/55-security-review-and-ci-gates.md)
