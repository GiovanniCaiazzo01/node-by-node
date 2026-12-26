# Three local observations

These numbers came from three consecutive runs of `node example.mjs` on **2026-11-14**, Linux 6.18.57 x86_64, Node.js `v22.16.0`, npm `10.9.2`. The disposable HTTP server and closed-loop `fetch()` clients ran inside the **same Node.js process** on `127.0.0.1`. Each trial used 20 excluded warm-up requests, 100 measured `GET /tickets?status=open` requests, four concurrent loops and a 1,000 ms request timeout. The route returned one fixed JSON ticket; it used no Fastify, PostgreSQL or Redis. Other programs may have been running on the machine.

| Trial | Measured attempts | Failures | Completed attempts/s | Successful p50 (ms) | Successful p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 100 | 0 | 841.8 | 4.62 | 7.64 |
| 2 | 100 | 0 | 640.3 | 5.49 | 11.29 |
| 3 | 100 | 0 | 1077.5 | 3.51 | 4.95 |

The code did not change between runs, yet throughput in the fastest run was about 1.7 times that of the slowest. A code change that appeared to give a 30% gain in this setup could easily be noise. Your numbers will differ, so compare them only with other runs on your machine.
