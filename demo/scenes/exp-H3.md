Сделай обычный калькулятор с кнопками, прямо в ответе.
---
Калькулятор для целых чисел с четырьмя действиями. Цепочки работают: например, 7 + 5 × 2 считается слева направо, как на обычном калькуляторе.

<state cur=0 prev=0 op="" />
<let result={op === "+" ? prev + cur : op === "-" ? prev - cur : op === "*" ? prev * cur : op === "/" ? (cur === 0 ? 0 : prev / cur) : cur} />

<metric label="Экран" value={cur} />

<grid columns=4>
<grid-item><button onpress={set(cur, cur === 0 ? 7 : cur * 10 + 7)}>7</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 8 : cur * 10 + 8)}>8</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 9 : cur * 10 + 9)}>9</button></grid-item>
<grid-item><button onpress={seq(set(prev, result), set(op, "/"), set(cur, 0))}>÷</button></grid-item>

<grid-item><button onpress={set(cur, cur === 0 ? 4 : cur * 10 + 4)}>4</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 5 : cur * 10 + 5)}>5</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 6 : cur * 10 + 6)}>6</button></grid-item>
<grid-item><button onpress={seq(set(prev, result), set(op, "*"), set(cur, 0))}>×</button></grid-item>

<grid-item><button onpress={set(cur, cur === 0 ? 1 : cur * 10 + 1)}>1</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 2 : cur * 10 + 2)}>2</button></grid-item>
<grid-item><button onpress={set(cur, cur === 0 ? 3 : cur * 10 + 3)}>3</button></grid-item>
<grid-item><button onpress={seq(set(prev, result), set(op, "-"), set(cur, 0))}>−</button></grid-item>

<grid-item><button onpress={seq(set(cur, 0), set(prev, 0), set(op, ""))}>C</button></grid-item>
<grid-item><button onpress={set(cur, cur * 10)}>0</button></grid-item>
<grid-item><button onpress={seq(set(cur, result), set(op, ""), set(prev, 0))}>=</button></grid-item>
<grid-item><button onpress={seq(set(prev, result), set(op, "+"), set(cur, 0))}>+</button></grid-item>
</grid>

Пока без десятичных знаков: дробный результат деления можно увидеть, но дальше набирать от него нельзя.
