Test me: give me a task on the accusative.
---
Pick what fits after **βλέπω** ("I see").

<state answer="" />

<card>
<title size=lg>Εγώ βλέπω ___ .</title>
<caption>I see my brother.</caption>
<radio-group bind="answer">
{#each ["ο αδελφός", "τον αδελφό", "του αδελφού"] as a}
<radio value={a}>{a}</radio>
{/each}
</radio-group>
{#if answer === "τον αδελφό"}
[Right.]{.green} After βλέπω comes the accusative: [τον]{.blue} αδελφό.
{:else}
{#if answer !== ""}
[Not quite.]{.orange} "{answer}" is not the accusative. Whom do I see? [τον]{.blue} αδελφό.
{/if}
{/if}
</card>
