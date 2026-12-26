# Solution — Record your Node.js environment

## Install, then record

For a new attempt, run this from the Chapter 2 directory with nvm loaded:

```sh
nvm install --lts &&
  practice=$(mktemp -d ./my-environment.XXXXXX) &&
  cd "$practice" &&
  node --version > .nvmrc &&
  nvm install &&
  nvm use
```

`nvm install --lts` finds the latest available LTS and selects it. `node --version > .nvmrc` then records that installed release, including a final newline. If you reused the directory from the lesson, check the exact version already recorded there and run `nvm use`.

The following `nvm install` and `nvm use` read the new file. They request the recorded release, even if another LTS becomes available later.

The chapter's starting [solution/.nvmrc](./solution/.nvmrc) contains `lts/*`, like the lesson's file. It demonstrates following LTS updates. Your lab replaces that moving request with a record of your own selected release.

## Save the observations

Still in your practice directory:

```sh
{
  uname -sm
  nvm --version
  node --version
  npm --version
  command -v node
  command -v npm
} > observations.txt
bash ../example.sh
bash ../check.sh .
```

Both executable paths should be inside the same nvm-managed Node.js installation. The final line should be:

```text
PASS: Node.js LTS and npm selected through nvm
```

The check uses your `.nvmrc` rather than a version copied from the lesson. It loads nvm internally without selecting a different Node.js, so a mismatched active version is still reported as a failure.

## Check another terminal

Open a new terminal and return to the same practice directory:

```sh
command -v nvm
nvm use
bash ../check.sh .
```

If nvm is missing, check the startup-file loading instructions from the lesson.

## Observe a failure

In your practice directory:

```sh
cp .nvmrc .nvmrc.saved
printf 'not-a-version\n' > .nvmrc
bash ../check.sh .
printf 'Exit status: %s\n' "$?"
mv .nvmrc.saved .nvmrc
bash ../check.sh .
```

The first check reports an invalid version request and exits with status `1`. Restoring the file should make the check pass. No runtime installation or selection happens during this experiment.

To check the supplied starting solution directly, return to the chapter directory:

```sh
nvm use
bash check.sh ./solution
```

## Understand the four actions

- **Install:** `nvm install --lts` contacts the release source, installs the latest LTS if needed, and selects it.
- **Select:** `nvm use` reads `.nvmrc` and selects a matching installed release in the current shell. It does not download a newer one.
- **Record:** `node --version > .nvmrc` stores the release actually running. Future selection can return to it. The file does not update itself.
- **Set a default:** `nvm alias default "$(node --version)"` records a user-level preference for new terminals that load nvm normally. A project's `.nvmrc` is a separate request applied when you run nvm there.

`cd` changes the working directory, not the Node.js version. Without extra shell integration, you still run `nvm use` yourself.

A release still identifies itself as LTS after its support period has ended, so the check will not warn you about an outdated pin.
