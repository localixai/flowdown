Our API takes 1.4 s to start. Show me how to move it to Bun, and check I got it.
---
## Moving the API to Bun

The service will start in [**80 ms**]{.green} instead of *1.4 s*, and the ~~webpack~~ build
step goes away. The entry stays `src/main.ts`; [the guide](https://bun.sh/guides) has the rest.

> [!STATS]
- **17×** faster start
- **4 s** clean install

> [!WARNING] Downtime
> The first deploy restarts every pod at once. Do it outside peak hours.

> [!STEPS] Migration
1. **Install**
   One binary, no version manager.
   ```sh
   curl -fsSL https://bun.sh/install | bash
   ```
2. **Swap the scripts**
   Replace `node` with `bun` in `package.json`.
3. **Run the suite**
   `bun test` reads the files `jest` did.

> [!TABS] Start it
#### Dev
```sh
bun --watch src/main.ts
```
#### Prod
```sh
bun src/main.ts
```

### Before and after

| | Node 22 | Bun 1.4 |
| --- | ---: | ---: |
| Cold start | 1.4 s | 80 ms |
| Install | 38 s | 4 s |

> [!PROS]
- one binary
- TypeScript as is

> [!CONS]
- one native module waits

```tree
api/
├── src/
│   └── main.ts    # entry point
├── bun.lock       # was package-lock.json
└── package.json
```

Throughput follows $r = n / t$: the same pods serve more requests.

> [!DETAILS] How it was measured
> The median of nine cold starts on one machine, after a warm-up.

> [!SOURCES]
- [Bun runtime](https://bun.sh/docs/runtime) — what differs from Node

<state pods={12} year={false} done={[]} answer="" />
<let unit={year ? 365 / 3600 : 1} />

<card>
<title>Time you get back</title>
<slider bind="pods" min=1 max=40 label="Pods started a day" />
<switch bind="year" label="Per year" />
<grid columns=2>
<grid-item><metric label="Node" value={(pods * 1.4 * unit).toFixed(1)} unit={year ? "h" : "s"} /></grid-item>
<grid-item><metric label="Bun" value={(pods * 0.08 * unit).toFixed(1)} unit={year ? "h" : "s"} color=green /></grid-item>
</grid>
</card>

<card>
<row justify=between>
<title>Ready to switch</title>
{#if done.length === 3}
<badge color=green>ready</badge>
{:else}
<badge>{done.length} of 3</badge>
{/if}
</row>
<checkbox bind="done" value="lock">Lockfile backed up</checkbox>
<checkbox bind="done" value="tests">Tests pass on Bun</checkbox>
<checkbox bind="done" value="ci">CI image switched</checkbox>
<progress value={done.length} max=3 color=green />
</card>

<card>
<title>Quick check</title>
<caption>Which command runs the tests after the move?</caption>
<radio-group bind="answer">
{#each ["npm test", "bun test", "node --test"] as a}
<radio value={a}>{a}</radio>
{/each}
</radio-group>
{#if answer === "bun test"}
[Right.]{.green} It reads the same test files.
{:else}
{#if answer !== ""}
[Not quite.]{.orange} That one still runs on Node.
{/if}
{/if}
</card>
