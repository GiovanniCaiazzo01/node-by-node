# 2. Installing Node.js with nvm

One project needs the Node.js release it was built with. Another needs the newest one. A single system-wide installation cannot serve both, and replacing it often requires administrator rights.

**nvm** solves this by installing Node.js versions in your user account and letting you choose one per terminal or project. By the end of this chapter, you will have Node.js and npm running, know which installation is active, and be able to record a version for a project.

## 2.1 Choose the latest LTS

Node.js offers two release tracks you will encounter:

- **Current** contains the newest releases and features.
- **LTS**, short for Long-Term Support, follows a longer support lifecycle.

For this course, install the **latest available LTS**. nvm looks up the exact version when you install. The newest Current release may have a higher number than the newest LTS.

Three tools have different jobs:

| Tool | Purpose |
| --- | --- |
| Node.js | Runs JavaScript programs |
| npm | Manages packages and project commands; comes with Node.js |
| nvm | Installs and selects Node.js versions |

We will use npm in the next chapter. Here, we only need to confirm that it runs alongside Node.js.

If you already manage Node.js versions with another tool, such as fnm or mise, you can keep it and select the latest LTS there. Only this chapter's `check.sh` requires nvm.

## 2.2 Prepare your terminal

Use Bash or Zsh on a currently supported Linux or macOS system. On Windows, use a Linux distribution under WSL. nvm does not support Fish directly.

Check that Bash and curl are available:

```sh
command -v bash
command -v curl
```

If curl is missing on Linux, install it with your distribution's package manager.

On macOS, check the Command Line Tools:

```sh
xcode-select -p
```

If they are missing, run `xcode-select --install` and complete the installation dialog before continuing. Until those tools are installed, the system `git` command is only a placeholder, and the nvm installer fails.

### Choose the startup file

A shell startup file contains commands loaded when a terminal session begins. The nvm installer adds its loading instructions there.

Choose the block matching your terminal. On Linux with Bash:

```sh
touch "$HOME/.bashrc"
export PROFILE="$HOME/.bashrc"
```

With Zsh, including the usual macOS terminal:

```sh
touch "$HOME/.zshrc"
export PROFILE="$HOME/.zshrc"
```

With a Bash login terminal on macOS:

```sh
touch "$HOME/.bash_profile"
export PROFILE="$HOME/.bash_profile"
```

`touch` creates the file if it is missing without replacing its contents. `PROFILE` tells the installer which file to update. If you already use a custom startup file, use its path instead.

## 2.3 Install and load nvm

If `command -v nvm` already prints `nvm`, it is loaded. Check it with `nvm --version` and continue to the Node.js installation. There is no need to reinstall a working nvm setup.

For a fresh installation, download the official installer:

```sh
nvm_installer=$(mktemp) &&
  curl -fLsS https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh -o "$nvm_installer"
```

The URL names a specific nvm release, not a Node.js version. Newer nvm releases are listed in the [nvm repository](https://github.com/nvm-sh/nvm/releases).

After the download succeeds, open the file in your editor or inspect it with `less "$nvm_installer"`. The script downloads nvm and edits the startup file you selected. It runs with your user permissions, so do not add `sudo`.

```sh
bash "$nvm_installer"
```

If installation fails, resolve the reported error before continuing. After success, remove the temporary installer:

```sh
rm -- "$nvm_installer"
unset nvm_installer PROFILE
```

Now load nvm into the current terminal:

```sh
export NVM_DIR="$([ -z "${XDG_CONFIG_HOME-}" ] && printf %s "${HOME}/.nvm" || printf %s "${XDG_CONFIG_HOME}/nvm")"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
command -v nvm
nvm --version
```

The directory expression follows nvm's defaults: `~/.nvm`, or `$XDG_CONFIG_HOME/nvm` when that variable is set. Use your existing path instead if you installed nvm in a custom location.

`command -v nvm` should print `nvm`. Unlike `node`, nvm is a **shell function**. Loading `nvm.sh` defines that function in your shell; this is also why the installer adds loading instructions for future terminals.

## 2.4 Install Node.js and inspect the result

In the same terminal:

```sh
nvm install --lts
node --version
npm --version
command -v node
command -v npm
```

`nvm install --lts` downloads the latest LTS and selects it. The Node.js distribution includes npm, so no separate npm installation is needed.

Both executable paths should be inside the same Node.js installation under `$NVM_DIR/versions/node/`. The version numbers depend on when you install; Node.js and npm have separate version numbers.

Selecting a version changes this shell's `PATH`, the list of directories searched for commands. Programs launched from this terminal inherit that selection. Other open terminals keep their own.

You can make this installed release the default for new terminals:

```sh
nvm alias default "$(node --version)"
```

The default does not follow future releases. To fetch a newer LTS later, run `nvm install --lts` again, then update the default if needed.

## 2.5 Use .nvmrc for a directory

A `.nvmrc` file tells nvm which version a directory requests. This chapter includes one containing:

```text
lts/*
```

From the repository root:

```sh
cd chapters/02-installing-nodejs-with-nvm
nvm install
nvm use
bash example.sh
```

Without a version argument, `nvm install` reads `.nvmrc` and installs the requested release. Here, `lts/*` requests the latest LTS. `nvm use` selects the installed release that nvm resolves for that request; it does not download updates. nvm searches the current directory and then its parents for `.nvmrc`.

The [example](./example.sh) prints the command paths, runtime information, and npm version. It only inspects the selected environment; it does not change your terminal's selection.

### Follow updates or record a version?

`lts/*` is useful when you want installation to follow the latest LTS. An exact version is useful when you want to return to the same release later.

From this chapter's directory, record the release currently running in a fresh practice directory:

```sh
(
  set -e
  practice=$(mktemp -d ./my-environment.XXXXXX)
  cd "$practice"
  node --version > .nvmrc
  nvm use
  pwd
)
```

The redirect writes the actual version to the new directory's `.nvmrc`. Future `nvm install` commands in that directory request the recorded release. The block prints the practice path for the lab and returns you to this chapter's directory.

A fixed version does not update itself. You still need to move it forward for security fixes.

Changing directories alone does **not** switch Node.js versions. Run `nvm use` when you enter a project.

## 2.6 Laboratory and checks

Complete the [lab](./lab.md) to record and verify your own environment. The [solution](./solution.md) is separate.

From this chapter's directory:

```sh
nvm use
bash check.sh
node ../01-nodejs-and-runtime/check.mjs
```

The successful final lines are:

```text
PASS: Node.js LTS and npm selected through nvm
PASS: example and lab report
```

The first check confirms that the selected Node.js matches `.nvmrc`, identifies itself as LTS, and shares its nvm installation directory with npm. It accepts both `lts/*` and an exact version.

The check works offline, so it cannot tell whether a newer LTS has appeared or whether yours is still supported. Consult the [release schedule](https://nodejs.org/en/about/previous-releases) for that.

The second check runs chapter 1's reports with the selected runtime. If you have not run those examples yet, this is a good point to return to them.

## 2.7 If a command fails

- **nvm is missing:** load `nvm.sh` and check that your terminal reads the startup file edited by the installer. A new terminal should load it too; a non-interactive script may not read that file.
- **The wrong Node.js runs:** use `nvm use` in the project directory, then inspect `command -v node` and `command -v npm`. Use `type node` or `type npm` to look for a conflicting alias or function in your terminal.
- **A version is not installed:** run `nvm install` in the directory containing the intended `.nvmrc`.
- **A prefix or permission error appears:** avoid `sudo npm`. Check for a custom `prefix` setting in `~/.npmrc`, which is incompatible with nvm.
- **A download or checksum fails:** stop and resolve the cause. Do not bypass TLS or checksum validation. Check connectivity and whether your OS and architecture are supported by the release you are installing.

Before finishing, open a new terminal, return to this chapter, and run `command -v nvm`, `nvm use`, and `bash check.sh`. This confirms that your shell loads nvm beyond the session used for installation.

[Previous chapter](../01-nodejs-and-runtime/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../03-npm-and-reproducible-projects/README.md)

## Further reading

- [nvm README](https://github.com/nvm-sh/nvm/blob/v0.42.0/README.md): installation, `.nvmrc`, aliases and troubleshooting
- [Node.js releases](https://nodejs.org/en/about/previous-releases): which versions are supported and until when
- [Supported platforms](https://github.com/nodejs/node/blob/main/BUILDING.md#supported-platforms): operating systems and architectures with official binaries
- [`process.release`](https://nodejs.org/api/process.html#processrelease): the LTS metadata read by the check

[Verification record](../../docs/verification/02-installing-nodejs-with-nvm.md)
