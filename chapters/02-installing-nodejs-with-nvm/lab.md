# Laboratory — Record your Node.js environment

You have installed the latest LTS. Now give a practice directory its own version record and confirm that you can select it again in another terminal.

## Your task

If you followed the lesson's practice block, change to the path it printed. Otherwise, run this from the Chapter 2 directory to make a fresh attempt:

```sh
practice=$(mktemp -d ./my-environment.XXXXXX) && cd "$practice" && pwd
```

1. Make sure the latest LTS is selected with `nvm install --lts`.
2. If you started a fresh attempt, run `node --version > .nvmrc` to record the version actually running, including a final newline. If you reused the lesson's directory, inspect its existing `.nvmrc` first. The file should contain an exact version.
3. Run `nvm install` and `nvm use` without a version argument. Confirm that nvm finds your local file.
4. Save the following observations in `observations.txt`: your OS and architecture, nvm version, Node.js version, npm version, and the paths returned by `command -v node` and `command -v npm`.
5. From your practice directory, run:

   ```sh
   bash ../example.sh
   bash ../check.sh .
   ```

6. Open a new terminal, return to the same directory, and run `command -v nvm`, `nvm use`, and `bash ../check.sh .` again. Note whether the new terminal loaded nvm correctly.

The successful check ends with:

```text
PASS: Node.js LTS and npm selected through nvm
```

Node.js and npm should resolve inside the same installation under `$NVM_DIR/versions/node/`. Node.js and npm have different version numbers.

## Try an invalid request

Save a copy of your lab's `.nvmrc`. Temporarily replace its contents with `not-a-version` followed by a newline, then run `bash ../check.sh .`.

The check should fail. Restore your saved file and run it again; it should pass. There is no need to run `nvm install` or download another release during this experiment.

When you finish, run `cd ..` to return to Chapter 2 and continue with the lesson's final checks.

## Explain the selection

In `answers.md`, explain the difference between:

- Installing the latest LTS.
- Selecting a version already installed.
- Recording an exact version in `.nvmrc`.
- Choosing a personal default for new terminals.

Include why running `cd` alone does not select a version, and why a successful local check cannot prove you have the latest available release.

Your work is complete when both terminals can select the recorded version, the check accepts the valid file and rejects the invalid one, and your explanation distinguishes those four actions.

The separate [solution](./solution.md) walks through each step.
