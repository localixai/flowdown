Проверь меня: дай задание на винительный.
---
Выбери, что подходит после **βλέπω** («я вижу»).

<state answer="" />

<card>
<title size=lg>Εγώ βλέπω ___ .</title>
<caption>Я вижу брата.</caption>
<radio-group bind="answer">
{#each ["ο αδελφός", "τον αδελφό", "του αδελφού"] as a}
<radio value={a}>{a}</radio>
{/each}
</radio-group>
{#if answer === "τον αδελφό"}
[Верно.]{.green} После βλέπω нужен винительный: [τον]{.blue} αδελφό.
{:else}
{#if answer !== ""}
[Не совсем.]{.orange} «{answer}» — не винительный. Кого вижу? [τον]{.blue} αδελφό.
{/if}
{/if}
</card>
