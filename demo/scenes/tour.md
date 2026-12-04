Our API takes 1.4 s to start. Show me how to move it to Bun, and check I got it.
---
## Moving the API to Bun

It will start in [**80 ms**]{.green} instead of *1.4 s*, and the ~~webpack~~ build step goes away.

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

---

| | Node 22 | Bun 1.4 |
| --- | ---: | ---: |
| Cold start | 1.4 s | 80 ms |
| Install | 38 s | 4 s |

- [x] back up the lockfile
- [ ] switch the CI image

<state pods={12} answer="" />

<card>
<title>Time you get back</title>
<slider bind="pods" min=1 max=40 label="Pods started a day" />
<grid columns=2>
<grid-item><metric label="Node" value={(pods * 1.4).toFixed(1)} unit="s" /></grid-item>
<grid-item><metric label="Bun" value={(pods * 0.08).toFixed(1)} unit="s" color=green /></grid-item>
</grid>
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
