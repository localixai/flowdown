Check what I learned this week, and how far I am from my goal.
---
A quick check first, then your week. Everything below is the reply's own text: press, drag, choose.

<state answer="" goal={5} done={3} />

<card>
<title>Which word fits?</title>
<caption>She ___ to school yesterday.</caption>
<radio-group bind="answer">
{#each ["go", "went", "gone"] as a}
<radio value={a}>{a}</radio>
{/each}
</radio-group>
{#if answer === "went"}
[Right.]{.green} Yesterday is the past, so the past simple: she [went]{.blue}.
{:else}
{#if answer !== ""}
[Not quite.]{.orange} "{answer}" does not fit after yesterday. Which form is the past?
{/if}
{/if}
</card>

<card>
<row justify=between>
<title>Your week</title>
{#if done >= goal}
<badge color=green>goal reached</badge>
{:else}
<badge color=blue>{goal - done} to go</badge>
{/if}
</row>
<slider bind="goal" min=3 max=10 label="Goal" unit="lessons" />
<progress value={done} max={goal} label="Lessons done" color=green />
<row>
<button onpress={set(done, min(goal, done + 1))}>+ lesson</button>
<button onpress={send("Make me a plan for the rest of the week")}>Plan the rest</button>
</row>
</card>
