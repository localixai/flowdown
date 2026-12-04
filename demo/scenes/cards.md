Make flash cards to practise the phrases from my answers.
---
Here are the key phrases from your answers. Press a card to see the Greek and how to say it; "Got it" marks it learned.

<let cards={[["Με λένε", "My name is", "me LE-ne"], ["Είμαι παντρεμένος", "I am married", "EE-me pan-dre-MEH-nos"], ["Έχω μια μικρή οικογένεια", "I have a small family", "EH-kho mya mee-KREE ee-ko-YEH-nee-a"], ["Μένω στην Κύπρο", "I live in Cyprus", "MEH-no steen KEE-pro"], ["Γράφω κώδικα", "I write code", "GRA-fo KO-dee-ka"], ["Μαθαίνω ελληνικά", "I am learning Greek", "ma-THEH-no e-lee-nee-KA"]]} />
<state i={0} flip={false} known={[]} />

<card>
<row justify=between>
<caption>Card {i + 1} of {cards.length}</caption>
<caption>Learned: {known.length}/{cards.length}</caption>
</row>
<progress value={known.length} max={cards.length} color=green />
<pressable onpress={toggle(flip)}>
{#if flip}
<title size=xl>{cards[i][0]}</title>
<caption>{cards[i][2]}</caption>
{:else}
<caption>Say it in Greek</caption>
<title size=xl>{cards[i][1]}</title>
{/if}
</pressable>
<grid columns=2>
<grid-item><button onpress={seq(set(i, (i + 1) % cards.length), set(flip, false))}>Still learning</button></grid-item>
<grid-item><button color=green onpress={seq(set(known, known.includes(i) ? known : [...known, i]), set(i, (i + 1) % cards.length), set(flip, false))}>Got it</button></grid-item>
</grid>
</card>

<row>
<button onpress={send("Add more A2 questions and answers")}>More questions</button>
<button onpress={send("Make exercises on these phrases")}>Exercises on the phrases</button>
</row>
