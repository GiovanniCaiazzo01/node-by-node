# Verification record: 2. Installing Node.js with nvm

Dated evidence for [the lesson](../../chapters/02-installing-nodejs-with-nvm/README.md). Each entry describes what was run at that time, not the current state of every environment.

## Sources and verification record

1. [Official nvm README](https://github.com/nvm-sh/nvm/blob/v0.40.8/README.md) and [installer](https://github.com/nvm-sh/nvm/blob/v0.40.8/install.sh): installation, shell initialization, macOS tools, LTS commands, aliases, and `.nvmrc` behavior.
2. [Node.js release index](https://nodejs.org/dist/index.json), [release schedule](https://github.com/nodejs/Release/blob/main/schedule.json), and [platform requirements](https://github.com/nodejs/node/blob/v24.22.1/BUILDING.md#supported-platforms): release selection, support lifecycle, and binary compatibility.
3. [Node.js process API](https://nodejs.org/api/process.html#processrelease): LTS metadata used by the check. This metadata is not proof of current support status.

Sources were consulted again on **2026-10-25**. The [nvm latest-release API](https://api.github.com/repos/nvm-sh/nvm/releases/latest) reported **v0.40.8**. The Node.js index reported **v24.22.1** as the latest LTS, with bundled npm **11.19.1**; **v26.12.1** was the latest Current release. These are observations from that date, not required versions for the course.

The versioned platform table reviewed covers GNU/Linux glibc x64/arm64 and macOS Intel/Apple Silicon. Use an OS still supported by its vendor and check requirements for the release nvm selects. This lesson does not cover Alpine/musl or source compilation.

Execution checks repeated on **2026-10-25**, Linux x86_64, Bash:

- Installed nvm in a fresh temporary `HOME` with its own `.bashrc`. No personal startup files were changed.
- Ran `nvm install --lts`: it selected Node.js **v24.22.1**, verified the download checksum, and provided npm **11.19.1**. Set the default from the installed version.
- Ran `bash -n` on both shell scripts, then the example, chapter check, and `bash check.sh ./solution`. All passed.
- Reproduced the lab with an exact version recorded from the running executable, no-argument `nvm install` / `nvm use`, an invalid request, and restoration of the valid file.
- Confirmed rejection of a missing file, missing final newline, extra lines, an uninstalled version, a mismatched active version, inactive nvm selection, and a foreign npm executable earlier on `PATH`.
- Installed Current **v26.12.1** only in the isolated test environment and confirmed that the checker rejected it as non-LTS; then selected LTS again.
- Opened a separate interactive Bash process using the temporary profile: nvm loaded and chapter selection/check passed. This was not a graphical terminal login.
- Ran chapter 1's checker with the nvm-installed LTS: `PASS: example and lab report`. Chapter 2 checks ended with `PASS: Node.js LTS and npm selected through nvm`.

macOS instructions are documentation-reviewed, not execution-tested. Linux arm64, custom startup layouts, and graphical terminal login are also untested.

The video provided topic inspiration. The installation commands and runtime claims follow the official sources above.
