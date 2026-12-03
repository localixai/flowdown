Бойлер на крыше, каждый раз сливаю воду минут 15, пока не пойдёт горячая. Сколько это стоит?
---
Посчитаем по вашим цифрам: напор около 10 л/мин, слив 15 минут, тариф 2 € за 1000 литров. Двигайте ползунки — всё ниже пересчитается.

<state flow={10} minutes={15} tariff={2} />
<let once={flow * minutes / 1000 * tariff} />

<card>
<title>Калькулятор расхода воды</title>
<slider bind="flow" min=2 max=20 label="Напор воды" unit="л/мин" />
<slider bind="minutes" min=1 max=30 label="Время слива" unit="мин" />
<input bind="tariff" label="Тариф за 1000 литров (€)" />
<divider />
<grid columns=2>
<grid-item><metric label="Расход за один раз" value={flow * minutes} unit="л" /></grid-item>
<grid-item><metric label="Стоимость за один раз" value={`€${once.toFixed(2)}`} /></grid-item>
<grid-item><metric label="Расход за месяц" value={(flow * minutes * 30 / 1000).toFixed(2)} unit="м³" /></grid-item>
<grid-item><metric label="Стоимость за месяц" value={`€${(once * 30).toFixed(2)}`} /></grid-item>
</grid>
<caption>Стоимость за месяц в зависимости от времени слива, €</caption>
<chart type=line x="min" y="cost" data={range(0, 31, 5).map(t => ({min: `${t} мин`, cost: t * flow * tariff / 1000 * 30}))} />
</card>

{#if minutes > 5}
**Но ждать горячую воду {minutes} минут — это ненормально.** Даже если бак на крыше, обычно хватает нескольких десятков секунд или пары минут.
{/if}
