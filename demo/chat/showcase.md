Show me what else replies like these can do.
---
Everything below is plain reply text: the model writes tags, and the app draws them. Press, drag, choose.

<state goal={8} done={5} plan="Pro" yearly={false} />
<let price={plan === "Pro" ? 12 : plan === "Team" ? 30 : 0} />

<card>
<row justify=between>
<title>A week of lessons</title>
<badge color=green>in progress</badge>
</row>
<progress value={done} max={goal} label="Lessons done" color=blue />
<slider bind="goal" min=3 max=14 label="Goal for the week" unit="lessons" />
<row>
<button onpress={set(done, min(goal, done + 1))}>+ lesson</button>
<button onpress={set(done, max(0, done - 1))}>− lesson</button>
</row>
{#if done >= goal}
[Goal reached.]{.green} Time to raise the bar.
{:else}
**{goal - done}** to go, about {(goal - done) * 15} minutes.
{/if}
</card>

<card>
<title>Plan</title>
<radio-group bind="plan">
{#each ["Basic", "Pro", "Team"] as p}
<radio value={p}>{p}</radio>
{/each}
</radio-group>
<switch bind="yearly" label="Pay yearly, −20%" />
<metric label="A month" value={price === 0 ? "free" : `€${(price * (yearly ? 0.8 : 1)).toFixed(2)}`} />
</card>

<chart type=bar x="day" y="min" unit="min" color=teal data={[{day: "Mon", min: 20}, {day: "Tue", min: 35}, {day: "Wed", min: 10}, {day: "Thu", min: 45}, {day: "Fri", min: 30}, {day: "Sat", min: 60}, {day: "Sun", min: 15}]} />

<row>
<button onpress={send("Make me a study plan for the week")}>Make a plan</button>
<button onpress={send("Explain how you draw these blocks")}>How does it work?</button>
</row>
