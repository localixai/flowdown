Сделай карточки для тренировки фраз из моего рассказа.
---
Вот главные фразы из твоего рассказа. Нажми на карточку, чтобы увидеть греческий и произношение; «Запомнил» отмечает её выученной.

<let cards={[["Με λένε", "Меня зовут", "Мэ ле́нэ"], ["Είμαι παντρεμένος", "Я женат", "И́мэ пандреме́нос"], ["Έχω μια μικρή οικογένεια", "У меня маленькая семья", "Э́хо мья микри́ икоге́ния"], ["Μένω στην Κύπρο", "Я живу на Кипре", "Ме́но стин Ки́про"], ["Γράφω κώδικα", "Я пишу код", "Гра́фо ко́дика"], ["Μαθαίνω ελληνικά", "Я учу греческий", "Матэ́но элиника́"]]} />
<state i={0} flip={false} known={[]} />

<card>
<row justify=between>
<caption>Карточка {i + 1} из {cards.length}</caption>
<caption>Выучено: {known.length}/{cards.length}</caption>
</row>
<progress value={known.length} max={cards.length} color=green />
<pressable onpress={toggle(flip)}>
{#if flip}
<title size=xl>{cards[i][0]}</title>
<caption>{cards[i][2]}</caption>
{:else}
<caption>Переведи на греческий</caption>
<title size=xl>{cards[i][1]}</title>
{/if}
</pressable>
<grid columns=2>
<grid-item><button onpress={seq(set(i, (i + 1) % cards.length), set(flip, false))}>Ещё учу</button></grid-item>
<grid-item><button color=green onpress={seq(set(known, known.includes(i) ? known : [...known, i]), set(i, (i + 1) % cards.length), set(flip, false))}>Запомнил</button></grid-item>
</grid>
</card>

<row>
<button onpress={send("Добавь ещё вопросы и ответы уровня A2")}>Продолжить с новыми вопросами</button>
<button onpress={send("Сделай упражнения на эти фразы")}>Упражнения на фразы</button>
</row>
