Бойлер на крыше, сливаю воду 15 минут, напор 10 л/мин, тариф 2 € за м³. Сколько стоит? Сделай калькулятор.
---
За один слив уходит 15 мин × 10 л/мин = 150 л, то есть 0,15 м³. При тарифе 2 € за м³ это 0,30 € за слив. Если сливать каждый день, за год выходит около 109 €. Двигайте ползунки, чтобы поменять цифры.

<state minutes=15 flow=10 price=2 perWeek=7 />
<let litres={minutes * flow} />
<let perDrain={litres / 1000 * price} />
<let perYear={perDrain * perWeek * 52} />

<slider bind="minutes" min=1 max=30 step=1 label="Минут слива" />
<slider bind="flow" min=2 max=20 step=0.5 label="Напор, л/мин" />
<slider bind="price" min=0.5 max=5 step=0.1 label="Тариф, € за м³" />
<slider bind="perWeek" min=1 max=7 step=1 label="Сливов в неделю" />

<grid columns=3>
<grid-item>
<metric label="Воды за слив" value={litres} unit="л" />
</grid-item>
<grid-item>
<metric label="За один слив" value={perDrain.toFixed(2)} unit="€" />
</grid-item>
<grid-item>
<metric label="В год" value={perYear.toFixed(2)} unit="€" />
</grid-item>
</grid>

Считается только вода. Если у вас есть плата за канализацию, она добавится сверху.
