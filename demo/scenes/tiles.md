=== steps
> [!STEPS] Roll back
1. **Find the last good release**
   `git log --oneline main`
2. **Deploy it**
   ```sh
   bun run deploy --ref v1.4.2
   ```
3. **Check the health page**

> [!WARNING] Migrations
> A rollback does not undo one. Run `db:down` first.
=== code
```tree
my-app/
└── src/
    ├── main.ts      # entry point
    └── users.ts     # one route
```

```ts title="src/users.ts"
export const users = route('/users/:id',
  async ({ params }) => {
    const user = await db.find(params.id)
    return Response.json(user)
  })
```
=== figures
> [!STATS]
- **−41%** build time
- **125 s** a build now

| Step | Before | After |
| --- | ---: | ---: |
| Install | 18 s | 18 s |
| Types | 71 s | 0 s |
| Bundle | 123 s | 107 s |

> [!SOURCES]
- [Bundler options](https://bun.sh/docs/bundler) — type checks in their own job
=== diagram
```mermaid
sequenceDiagram
  You->>App: Send a message
  App->>Model: The conversation
  Model-->>App: The first tokens
  App-->>You: A block, drawn
  Model-->>App: The last tokens
  App-->>You: The reply, whole
```
=== math
The loss for the true class $y$:

$$
\mathcal{L} = -\sum_{i=1}^{K} y_i \log p_i, \quad p_i = \frac{e^{z_i}}{\sum_j e^{z_j}}
$$

Its gradient is the error itself:

$$
\frac{\partial \mathcal{L}}{\partial z} = \underbrace{p - y}_{\text{prediction minus truth}}
$$
=== card
<state goal={5} done={3} />

<card>
<row justify=between>
<title>Your week</title>
<badge color=blue>{goal - done} to go</badge>
</row>
<slider bind="goal" min=3 max=10 label="Goal" unit="lessons" />
<progress value={done} max={goal} label="Lessons done" color=green />
<row>
<button onpress={set(done, min(goal, done + 1))}>+ lesson</button>
<button onpress={send("Plan the rest of my week")}>Plan the rest</button>
</row>
</card>
