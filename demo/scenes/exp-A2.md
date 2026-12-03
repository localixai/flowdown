Бойлер на крыше, сливаю воду 15 минут, напор 10 л/мин, тариф 2 € за м³. Сколько стоит? Сделай калькулятор.
---
<state minutes={15} flow={10} price={2} times={30} />
<let litres={minutes * flow} />
<let once={litres / 1000 * price} />
<let month={once * times} />

При ваших цифрах один слив стоит около [0,30 €]{.blue}: 15 мин × 10 л/мин = 150 л = 0,15 м³, умножить на 2 €. Ниже можно менять любое число.

<card>
<title>Калькулятор слива воды</title>
<slider bind="minutes" min=1 max=40 step=1 label="Минут слива" />
<slider bind="flow" min=2 max=20 step=1 label="Напор, л/мин" />
<slider bind="price" min=0.5 max=6 step=0.1 label="Тариф, € за м³" />
<slider bind="times" min=1 max=90 step=1 label="Сливов в месяц" />
<divider />
<row>
<metric label="Воды за раз" value={litres} unit="л" />
<metric label="Один слив" value={once.toFixed(2)} unit="€" />
<metric label="За месяц" value={month.toFixed(2)} unit="€" />
</row>
<caption>Слив в месяц: {times} раз. За год выйдет {(month * 12).toFixed(2)} €.</caption>
</card>

Для сравнения: слив каждый день за месяц — это 30 раз и около 9 €. Если слив получается дороже горячей воды, которую вы потом используете, подумайте о рециркуляционном насосе или таймере.
