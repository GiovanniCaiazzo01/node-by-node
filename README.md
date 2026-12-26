# node-by-node

**A free, hands-on book about Node.js, from your first script to a backend you can measure, break and recover.**

You learn how Node.js runs code, build HTTP services, work with PostgreSQL and Fastify, and diagnose concurrency, memory and performance problems. Each chapter has a runnable example, a lab with a checker, and a separate solution.

## What you build

The running example is a **Support Desk API**. By the end it has accounts, sessions, tickets, background jobs and a transactional outbox.

The [capstone](capstone/README.md) puts it together with Fastify, PostgreSQL, Redis and BullMQ, then breaks it. The recovery drill stops Redis, kills the relay after it queues a job but before it records that, and kills the worker mid-job. It then checks that the notification still arrives and is recorded exactly once.

```mermaid
flowchart LR
  Client --> API["Fastify API"]
  API -->|"ticket + outbox row, one transaction"| DB[("PostgreSQL")]
  DB --> Relay["Outbox relay"]
  Relay --> Queue[("Redis / BullMQ")]
  Queue --> Worker
  Worker -->|"receipt, unique per event"| DB
```

## Start here

You should know modern JavaScript and basic TypeScript. Use Linux or macOS and follow [Chapter 2](chapters/02-installing-nodejs-with-nvm/README.md) to select a supported Node.js LTS release with nvm if you need to set up Node.js first.

From the directory containing this README, run the first example and its checker:

```sh
node chapters/01-nodejs-and-runtime/example.mjs
node chapters/01-nodejs-and-runtime/check.mjs
```

Open [Chapter 1](chapters/01-nodejs-and-runtime/README.md) to read the report. Follow the [88-chapter curriculum](CONTENTS.md) in order. Each chapter takes you through an example, an independent lab and a separate explained solution. When a chapter shows `cd chapters/...`, start from the repository root. Run lab commands from the chapter directory unless the lab names another location. Run `npm ci` in the directory that contains the lesson’s `package.json`.

| Have this ready | When you first need it |
| --- | --- |
| Access to the npm registry | The [TypeScript toolchain in Chapter 4](chapters/04-modules-and-essential-typescript/README.md#47-checking-and-building-are-separate-jobs). The JavaScript example runs first. |
| Docker Compose | The [disposable PostgreSQL environment in Chapter 29](chapters/29-postgresql-in-a-disposable-local-environment/README.md). The [Redis fixture in Chapter 56](chapters/56-redis-data-structures-and-clients/README.md) is separate. |
| Cloud provider credentials | Only for separate provider rehearsals. The [attachment lab in Chapter 64](chapters/64-object-storage-via-cloudinary/README.md#642-observe-the-partial-failure-without-a-cloud-account) and [sign-in lab in Chapter 65](chapters/65-google-sign-in-with-openid-connect/README.md#652-try-a-complete-offline-control-flow-model) run locally. |

See the [learning goals](docs/GOALS.md) for the scope, and [what has and has not been tested](docs/LOCAL-VERIFICATION.md) for the evidence.

### Loopback and HTTP proxies

If you enabled Node.js environment proxy support, add the local exercise hosts to the proxy exclusions in your course terminal before running an HTTP example or checker. Keep your existing exclusions so requests to other hosts follow the same configuration.

```sh
course_no_proxy_lower=${no_proxy:-${NO_PROXY:-}}
course_no_proxy_upper=${NO_PROXY:-${no_proxy:-}}
export no_proxy="127.0.0.1,localhost${course_no_proxy_lower:+,$course_no_proxy_lower}"
export NO_PROXY="127.0.0.1,localhost${course_no_proxy_upper:+,$course_no_proxy_upper}"
unset course_no_proxy_lower course_no_proxy_upper
```

Run the setup again if you open a new terminal. [Node.js built-in proxy support](https://nodejs.org/api/http.html#built-in-proxy-support).

## How this book was made

**AI wrote most of the text and code.** Giovanni Caiazzo chose the syllabus, set the rules and directed the work. AI tools also did the chapter-by-chapter review, so expect some mistakes that a specialist would catch.

To keep the book honest, the examples, solutions and lab checkers are run as tests, including against real PostgreSQL and Redis. Each chapter has a [dated verification record](docs/verification/README.md). Live Cloudinary uploads and Google sign-in have not been tested.

If something is wrong or unclear, please [open an issue](https://github.com/GiovanniCaiazzo01/node-by-node/issues). Corrections are the most useful contribution.

## Credits

The first syllabus was planned from notes on Sangam Mukherjee's [Node JS Full Course 2026](https://www.youtube.com/watch?v=XdH3gpcwnoA). The scope, project and text here are different, and technical claims link to official documentation. This book is not affiliated with or endorsed by that course.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md). Code is under the [MIT License](LICENSE). Text and diagrams are under [CC BY 4.0](LICENSE-CC-BY-4.0.txt).
