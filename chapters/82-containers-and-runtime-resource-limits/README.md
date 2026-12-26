# 82. Containers and runtime resource limits

You moved a Support Desk reporting task into a pool of CPU Worker threads in [Chapter 80](../80-a-bounded-cpu-worker-service/README.md). It runs well on your laptop. Then you deploy the service in a container limited to 1.5 CPUs. **Should the service still start as many Workers as the host has logical cores?**

A **container** runs a process with isolated filesystem and process views and, when configured, resource controls. On Linux, **control groups (cgroups)** account for and limit groups of processes. A container does not create extra CPU time. Adding Workers inside a restricted container can make them compete for the same CPU budget.

## 82.1 CPU bandwidth is not a CPU count

Docker's `--cpus=1.5` setting limits CPU runtime, rather than reserving two dedicated cores. On Linux with **cgroup v2**, a file called `cpu.max` commonly represents that limit as:

```text
150000 100000
```

The first number is a quota (microseconds of running time). The second is the scheduling period (also microseconds). The ratio is `1.5`. `max 100000` means this cgroup has no CPU bandwidth quota of its own; an ancestor or another resource control may still restrict it.

CPU *affinity* answers a different question: which logical processors may run this process? A 1.5-CPU quota and permission to run on eight processors can both be true.

That is why `os.cpus().length` is a poor Worker count: it still reports all eight. `os.availableParallelism()` is the better starting point. On Linux it considers affinity, and in current Node.js releases also the cgroup v2 quota. With Node.js 22.16 and eight processors, a 1.5-CPU quota makes it return `1`, and a 3-CPU quota makes it return `3`. Older releases ignored the quota, so check the value inside your own container.

Open [capacity.mjs](./capacity.mjs). `cpuQuotaCores()` parses the kernel format and rejects malformed input. `chooseWorkerCount()` takes the smallest of three numbers: the operator's cap, Node's parallelism estimate and the quota rounded down to whole Workers, with a minimum of one. Reading the quota directly shows where the limit comes from and also covers runtimes that ignore it. Rounding down is a cautious starting policy, not a measured optimum.

## 82.2 Observe the current process without Docker

Run these commands with Node.js 22 or newer:

```sh
cd chapters/82-containers-and-runtime-resource-limits
node example.mjs
node --test capacity.test.mjs
```

The example reads `/sys/fs/cgroup/cpu.max` and `/sys/fs/cgroup/memory.max` **only if available**. It prints their contents alongside `availableParallelism()`, visible logical CPU count, Node's resident memory (RSS) and its chosen Worker count. Missing cgroup v2 files appear as unavailable; they do not prove the host has unlimited resources. A permission error is reported rather than hidden. `WORKER_CAP=2 node example.mjs` sets a smaller operator limit. A malformed cap fails before any work is started.

A container's `memory.max` file is a separate memory ceiling. `max` means no limit in that cgroup file; a number is a byte limit. **RSS is not the same as container-wide memory consumption.** Other processes, page cache and some kernel memory can count toward the cgroup's total. A process that crosses a hard memory limit may be killed by the kernel; a JavaScript `try/catch` cannot promise to recover from that.

V8's heap limit is a third number, and it does not always fit inside the container. In a 128 MiB cgroup, Node.js 22.16 still chose a default heap limit of about 259 MiB. Such a process can be killed before V8 ever reports a heap error. For small containers, set the limit yourself and leave room for buffers, thread stacks and native memory:

```sh
node --max-old-space-size=80 -p 'v8.getHeapStatistics().heap_size_limit / 2 ** 20'
```

The printed value, in MiB, is slightly higher than 80 because it includes V8's young generation. Each Worker thread has a heap of its own, so more Workers also need more memory.

## 82.3 Compare in a disposable container

If you have Docker on a Linux system with cgroup v2, build the small [Dockerfile](./Dockerfile). It runs the same script as an unprivileged user. Run from this chapter directory:

```sh
docker build -t node-by-node-ch82 .
docker run --rm --cpus=1.5 --memory=256m node-by-node-ch82
docker run --rm --cpus=0.5 --memory=128m -e WORKER_CAP=2 node-by-node-ch82
```

Look at `cpuMax`, `memoryMax`, `availableParallelism` and `chosenWorkerCount` in both runs. The first run should show a ratio of 1.5 and the second 0.5. Both should choose one Worker, while `hostLogicalCpusVisible` still shows every processor. If the values say `not available`, your Docker host uses a different cgroup version or cannot apply the limits.

Memory and CPU limits are not interchangeable: a memory limit may terminate the container, while a CPU bandwidth quota can lead to **throttling**—work pauses until more runtime is allowed. On cgroup v2, `cpu.stat` may expose `nr_throttled` and `throttled_usec` to help investigate CPU pressure. One measurement on an idle service does not show an application's throughput or tail latency.

## 82.4 Signals reach a process, not a promise

A container runtime normally asks its main process to stop with `SIGTERM`, then may force termination after a deadline. By default, `SIGTERM` ends a Node.js process at once. Registering a handler replaces that behavior, so the handler must let the process finish. An open socket or timer keeps it alive.

The main process of a container runs as PID 1, and Linux treats it differently: a signal with no handler is ignored there instead of ending the process. Without a handler, `docker stop` waits for its full deadline and then kills Node.

Run `node signal-demo.mjs` and wait for `ready pid=...`. The process prints that line once its `SIGTERM` handler is registered. From another terminal, send `kill -TERM <PID>` to that process. It prints `stopped after SIGTERM`, clears its timer and exits. `SIGKILL` cannot be caught. [Chapter 83](../83-rolling-deploys-shutdown-and-health/README.md) covers draining live requests and replacement deadlines.

Use the same image to see which process Docker stops:

```sh
(
  set -e
  container=$(docker run -d node-by-node-ch82 node signal-demo.mjs)
  trap 'docker rm -f "$container" >/dev/null' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM

  attempts=0
  until docker logs "$container" 2>&1 | grep -qx 'ready pid=1'; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 10 ]; then
      docker logs "$container"
      printf 'Timed out waiting for Node to report readiness\n' >&2
      exit 1
    fi
    sleep 1
  done

  docker stop --timeout 5 "$container" >/dev/null
  docker logs "$container"
  docker inspect --format 'Exit code: {{.State.ExitCode}}' "$container"
)
```

The block waits for Node to report `ready pid=1` before stopping the container. Look for `stopped after SIGTERM` and `Exit code: 0`. The handler clears the timer so the process can exit during the five-second grace period. The block removes its own container when it finishes.

## 82.5 Practice the quota decision

The [lab](./lab.md) starts with a function that rounds the 1.5-CPU quota **up**, creating two Workers where our policy chooses one. Fix it, then compare the [explained solution](./solution.md).

```sh
test -e answer.mjs || cp starter.mjs answer.mjs
node check.mjs ./answer.mjs
node check.mjs ./solution.mjs  # expected exit 0
node check.mjs ./starter.mjs   # expected exit 1
```

**Recap:** A CPU quota controls running time, not the number of visible CPU cores. Use resource limits and an operator cap as starting constraints, then measure actual queue waits, success rates, CPU throttling and memory to tune concurrency.

[Previous chapter](../81-scaling-queue-consumers/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../83-rolling-deploys-shutdown-and-health/README.md)

## Further reading

- [Node.js `os.availableParallelism()`](https://nodejs.org/api/os.html#osavailableparallelism) and [`--max-old-space-size`](https://nodejs.org/api/cli.html#--max-old-space-sizesize-in-mib).
- [Docker resource constraints](https://docs.docker.com/engine/containers/resource_constraints/): CPU and memory options and their effects.
- [Linux cgroup v2](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html): `cpu.max`, `cpu.stat` and `memory.max`.
- [Node.js signal events](https://nodejs.org/api/process.html#signal-events) and [docker stop](https://docs.docker.com/reference/cli/docker/container/stop/).

[Verification record](../../docs/verification/82-containers-and-runtime-resource-limits.md)
