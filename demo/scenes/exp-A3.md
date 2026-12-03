Сделай обычный калькулятор с кнопками, прямо в ответе.
---
<state d="" a={0} op="" shown="0" />
<let result={op == "+" ? a + d * 1 : op == "-" ? a - d * 1 : op == "*" ? a * d * 1 : op == "/" ? a / d * 1 : d * 1} />

<card>
<title>Калькулятор</title>
<metric label="Экран" value={d == "" ? shown : d} />
<grid columns=4>
<grid-item><button onpress={set("d", d + "7")}>7</button></grid-item>
<grid-item><button onpress={set("d", d + "8")}>8</button></grid-item>
<grid-item><button onpress={set("d", d + "9")}>9</button></grid-item>
<grid-item><button onpress={seq(set("a", d == "" ? a : d * 1), set("op", "/"), set("shown", d == "" ? shown : d), set("d", ""))}>÷</button></grid-item>
<grid-item><button onpress={set("d", d + "4")}>4</button></grid-item>
<grid-item><button onpress={set("d", d + "5")}>5</button></grid-item>
<grid-item><button onpress={set("d", d + "6")}>6</button></grid-item>
<grid-item><button onpress={seq(set("a", d == "" ? a : d * 1), set("op", "*"), set("shown", d == "" ? shown : d), set("d", ""))}>×</button></grid-item>
<grid-item><button onpress={set("d", d + "1")}>1</button></grid-item>
<grid-item><button onpress={set("d", d + "2")}>2</button></grid-item>
<grid-item><button onpress={set("d", d + "3")}>3</button></grid-item>
<grid-item><button onpress={seq(set("a", d == "" ? a : d * 1), set("op", "-"), set("shown", d == "" ? shown : d), set("d", ""))}>−</button></grid-item>
<grid-item><button onpress={set("d", d + "0")}>0</button></grid-item>
<grid-item><button onpress={set("d", d + ".")}>.</button></grid-item>
<grid-item><button onpress={seq(set("d", ""), set("a", 0), set("op", ""), set("shown", "0"))}>C</button></grid-item>
<grid-item><button onpress={seq(set("a", d == "" ? a : d * 1), set("op", "+"), set("shown", d == "" ? shown : d), set("d", ""))}>+</button></grid-item>
</grid>
<button onpress={seq(set("shown", "" + result), set("a", result), set("op", ""), set("d", ""))}>=</button>
</card>

Вводите число, нажмите действие, вводите второе число и нажмите «=». Цепочки вроде 2 + 3 + 4 считаются по шагам: после каждого действия экран показывает последнее введённое число, а итог появится по «=».
