# Contributing

Corrections matter most: a wrong claim, a confusing explanation, a command that fails, or a checker that rejects a valid answer.

## Report a problem

Open an issue with the chapter number, what you expected and what happened. For a failing command, include your operating system and `node --version`.

## Send a change

1. Keep each pull request to one problem.
2. Link official documentation for any changed technical claim.
3. Follow the [editorial guide](docs/EDITORIAL.md). Lessons teach the reader; test logs go in [docs/verification](docs/verification/README.md).
4. Run the checks that apply:

```sh
node scripts/check-links.mjs
node scripts/test-offline.mjs 8 24   # chapter numbers, or none for all
scripts/test-live.sh                 # PostgreSQL and Redis labs, needs Docker
```

To preview the website, run `npm ci && npm run dev` in `site/`.

If AI helped with your change, say so in the pull request and check the result yourself.

By contributing, you agree that your code is released under the [MIT License](LICENSE) and your text under [CC BY 4.0](LICENSE-CC-BY-4.0.txt).
