Help me prepare answers for the A2 speaking test: name, age, where I'm from, family, work, why I learn Greek.
---
Let's keep the answers strictly at **A2**: short sentences and common words, easy to learn and to record. Fill in this questionnaire and I'll write the Greek text, a transcription, a translation and notes on the words.

<state name="Alex" age={29} country="" members="" job="Developer" duties={["I write code"]} reasons={["I live in Cyprus"]} />

<card>
<title size=lg>Tell me about yourself</title>
<caption>I filled in a few fields myself. Change anything that's wrong.</caption>
<form onsubmit={send("Write my A2 answers in Greek, with a transcription and a translation", { name, age, country, members, job, duties, reasons })}>
**1. What is your name?**
<caption>Πώς σας λένε;</caption>
<input bind="name" />
<divider />
**2. How old are you?**
<caption>Πόσων χρονών είστε;</caption>
<input bind="age" />
<divider />
**3. Where are you from?**
<caption>Από πού είστε;</caption>
<radio-group bind="country">
{#each ["United Kingdom", "Ireland", "Germany", "Poland", "Ukraine"] as c}
<radio value={c}>{c}</radio>
{/each}
</radio-group>
<input bind="country" placeholder="Another country or city" />
<divider />
**4. Who is in your family, and how old are they?**
<caption>Πώς λένε τα μέλη της οικογένειάς σας;</caption>
<textarea bind="members" rows=2 placeholder="Names and ages" />
<divider />
**5. What do you do at work?**
<caption>Pick as many as fit.</caption>
{#each ["I write code", "I work at a computer", "I fix bugs", "I work in a team", "I lead a team"] as d}
<checkbox bind="duties" value={d}>{d}</checkbox>
{/each}
<button submit>Write my answers in Greek</button>
</form>
</card>
