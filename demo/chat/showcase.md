Покажи, что ещё умеют такие ответы.
---
Всё ниже — обычный текст ответа: модель пишет теги, а приложение их рисует. Нажимайте, двигайте, выбирайте.

<state goal={8} done={5} plan="Про" yearly={false} />
<let price={plan === "Про" ? 12 : plan === "Команда" ? 30 : 0} />

<card>
<row justify=between>
<title>Неделя занятий</title>
<badge color=green>в процессе</badge>
</row>
<progress value={done} max={goal} label="Уроков пройдено" color=blue />
<slider bind="goal" min=3 max=14 label="Цель на неделю" unit="уроков" />
<row>
<button onpress={set(done, min(goal, done + 1))}>+ урок</button>
<button onpress={set(done, max(0, done - 1))}>− урок</button>
</row>
{#if done >= goal}
[Цель выполнена.]{.green} Можно поднять планку.
{:else}
Осталось **{goal - done}** — это примерно {(goal - done) * 15} минут.
{/if}
</card>

<card>
<title>Тариф</title>
<radio-group bind="plan">
{#each ["Базовый", "Про", "Команда"] as p}
<radio value={p}>{p}</radio>
{/each}
</radio-group>
<switch bind="yearly" label="Годовая оплата, −20%" />
<metric label="В месяц" value={price === 0 ? "бесплатно" : `€${(price * (yearly ? 0.8 : 1)).toFixed(2)}`} />
</card>

<chart type=bar x="day" y="min" unit="мин" color=teal data={[{day: "Пн", min: 20}, {day: "Вт", min: 35}, {day: "Ср", min: 10}, {day: "Чт", min: 45}, {day: "Пт", min: 30}, {day: "Сб", min: 60}, {day: "Вс", min: 15}]} />

<row>
<button onpress={send("Составь мне план занятий на неделю")}>Составить план</button>
<button onpress={send("Объясни, как ты рисуешь эти блоки")}>Как это устроено?</button>
</row>
