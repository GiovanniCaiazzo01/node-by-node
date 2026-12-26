# Chapter 78 — Replicas and load balancing

Two copies of an API can run at the same time. But how does a client know which copy to call? And what happens when one copy stops responding?

A **replica** is an independently running copy of a service. A **load balancer** accepts requests at one address and chooses an available replica to handle each request. This chapter builds a small balancer in Node.js so you can see the decision, the process boundary and the failure directly. It serves fixed sample tickets so that routing is the only moving part.

## 78.1 One public address, two private listeners

In [Chapter 77](../77-cluster-in-practice/README.md), `node:cluster` workers shared a listening port under one primary process. Here, two **separately started** Node.js processes each listen on their *own* loopback port. A third HTTP server acts as a **reverse proxy**: a server that receives a client's HTTP request and makes another HTTP request to a backend. The client knows only the proxy address.

```text
        GET /tickets
             |
        [proxy :P]
          /    \
  [alpha :A]  [bravo :B]
   process 1   process 2
```

The operating system assigns the ports `P`, `A` and `B`, and all traffic stays on `127.0.0.1`. Unlike a cluster worker, each replica is a separate service instance, so it could later move to another host.

A simple selection policy is **round robin**: choose the next replica in a repeating sequence. With both replicas ready, six sequential requests alternate:

```text
alpha, bravo, alpha, bravo, alpha, bravo
```

Even distribution is not the same as greater capacity. Real requests have different costs, and a shared database may remain the bottleneck. Round robin is also [NGINX's default](https://nginx.org/en/docs/http/load_balancing.html) when you configure no other method.

## 78.2 A ready replica is different from a running process

A process can be alive but not ready for traffic, for example when its required database is unavailable. A **readiness check** asks whether the service should receive requests now. A liveness or process-existence signal answers a different question.

Our replica exposes two small endpoints in [replica.mjs](./replica.mjs): `GET /ready` replies with HTTP 200, and `GET /tickets` returns the same fixed ticket from either process. Each reply also reports its process ID and a *process-local* request counter.

The proxy in [proxy.mjs](./proxy.mjs) probes `/ready` for every incoming `/tickets` request, then [routing.mjs](./routing.mjs) selects among those that answered 200. Probing on every request is easy to observe but wasteful: it doubles the round trips for each client. Production balancers keep health state over time and set thresholds for removing and restoring targets. Open-source NGINX marks a server as failed when real requests to it fail (passive checks); [periodic active probes](https://docs.nginx.com/nginx/admin-guide/load-balancer/http-health-check/) are an NGINX Plus feature.

Readiness uses only the HTTP status, so the proxy cancels the unused response body. It [reads the ticket reply chunk by chunk](https://nodejs.org/api/webstreams.html#async-iteration) up to 8 KiB, which is plenty for this small JSON. A larger reply returns 502.

There is still a race: a replica can disappear **after** its readiness check. A selected backend that fails produces HTTP 502 (bad gateway). When none is ready, the proxy answers HTTP 503 (service unavailable).

The proxy does not replay a failed request. Repeating a write after an uncertain upstream failure can duplicate a side effect. This proxy supports only `GET /tickets`; a real one must also forward request bodies and headers, stream responses and notice when the client disconnects.

**A redirect is not proof of readiness.** By default, `fetch()` can follow a backend's `Location` header to another address. If `/ready` redirects, the probe might accept a different service's 200 as this replica's health. If `/tickets` redirects, the proxy could request a server outside its selected backend list. Both outbound calls therefore set `redirect: 'error'`. A redirected readiness check makes that replica unavailable (503 if none remain); a redirected ticket request produces 502, without following `Location`.

## 78.3 Run the separate processes

No packages or Docker are needed. Use Node.js 22 or newer and run the commands from this directory:

```sh
cd chapters/78-replicas-and-load-balancing
node --version
node example.mjs
```

The example starts two child processes and a proxy on a third port. It sends six requests one after another, stops `alpha`, sends three more and finally stops `bravo`. You should see:

```text
Six requests: alpha=3, bravo=3; distinct PIDs=true
After alpha stops: three responses from bravo (HTTP 200)
After both stop: HTTP 503 (no ready replicas)
```

Read [lifecycle.mjs](./lifecycle.mjs) to see how the parent waits for each child to announce its port over inter-process communication (IPC). It also limits how long it waits for startup and shutdown, and stops the children in `finally`.

## 78.4 Local memory is not shared service state

The request counters `1, 1, 2, 2, 3, 3` expose the boundary: both replicas run the same code, yet each starts its own counter at one. If you stored login sessions, rate-limit counters or mutable ticket data only in an in-memory object, switching replicas could change what a user sees. Keep authoritative data in the database or another shared service. Sticky sessions may keep a client on one replica for a time but do not make local memory durable or shared.

More replicas also mean more possible PostgreSQL pools. Recall the [pool-budget exercise from Chapter 76](../76-scaling-decisions-threads-processes-or-replicas/README.md): two processes may each configure separate connection limits. The proxy does not remove shared dependency limits.

## 78.5 Your lab: don't route to a stopped replica

Follow [lab.md](./lab.md) and repair the selection policy in a copy of [starter.mjs](./starter.mjs) named `answer.mjs`. The starter rotates over **all** replicas even when one has `ready: false`. Your implementation should rotate only over ready replicas, return no selection if none are ready, and reject malformed inputs. Compare with the independent [explained solution](./solution.md) only after attempting it.

```sh
node check.mjs ./answer.mjs     # expected PASS after your fix
node check.mjs starter.mjs      # expected FAIL: chooses a stopped replica
node check.mjs solution.mjs     # expected PASS
node --test replicas.test.mjs  # unit cases plus real loopback processes
```

The checker imports **trusted local code** supplied as an argument. Do not run someone else's unknown candidate file.

**Recap:** a load balancer supplies one address and decides where work goes. Readiness removes unavailable targets from the candidate set; it does not guarantee that a request will finish. Separate replicas isolate process memory, not shared database capacity.

[Previous chapter](../77-cluster-in-practice/README.md) · [Contents](../../CONTENTS.md) · [Next chapter](../79-stateless-request-handling/README.md)

## Further reading

- [NGINX HTTP load balancing](https://nginx.org/en/docs/http/load_balancing.html): upstream groups, balancing methods and passive failure detection.
- [NGINX HTTP health checks](https://docs.nginx.com/nginx/admin-guide/load-balancer/http-health-check/): passive and active checks compared.
- [Node.js child processes](https://nodejs.org/api/child_process.html): `fork()`, IPC messages and exit events.
- [Fetch redirect modes](https://fetch.spec.whatwg.org/#concept-request-redirect-mode): what `redirect: 'error'` means.

[Verification record](../../docs/verification/78-replicas-and-load-balancing.md)
