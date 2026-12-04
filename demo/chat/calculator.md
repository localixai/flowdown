Make me an ordinary calculator with buttons, right in the reply.
---
An ordinary calculator with a keypad: a chain is worked left to right, as on a real one (2 + 3 × 4 = 20), with decimals, percent and a sign key.

<state cur="0" prev={0} op="" fresh={true} />
<let calc={op === "+" ? prev + Number(cur) : op === "−" ? prev - Number(cur) : op === "×" ? prev * Number(cur) : op === "÷" ? (Number(cur) === 0 ? 0 : prev / Number(cur)) : Number(cur)} />
<let tidy={x => String(round(x, 10))} />
<let digit={d => seq(set(cur, fresh || cur === "0" ? d : cur.length < 12 ? cur + d : cur), set(fresh, false))} />
<let operate={o => seq(set(prev, op !== "" && !fresh ? calc : op === "" ? Number(cur) : prev), set(cur, op !== "" && !fresh ? tidy(calc) : cur), set(op, o), set(fresh, true))} />

<card size=sm>
<card>
<caption align=end>{op === "" ? "\u00a0" : `${tidy(prev)} ${op}`}</caption>
<title size=2xl align=end>{cur}</title>
</card>
<grid columns=4>
<grid-item><button size=lg variant=soft onpress={seq(set(cur, "0"), set(prev, 0), set(op, ""), set(fresh, true))}>C</button></grid-item>
<grid-item><button size=lg variant=soft onpress={set(cur, cur === "0" ? cur : cur.startsWith("-") ? cur.slice(1) : "-" + cur)}>±</button></grid-item>
<grid-item><button size=lg variant=soft onpress={seq(set(cur, tidy(Number(cur) / 100)), set(fresh, true))}>%</button></grid-item>
<grid-item><button size=lg variant=solid color=orange onpress={operate("÷")}>÷</button></grid-item>
<grid-item><button size=lg onpress={digit("7")}>7</button></grid-item>
<grid-item><button size=lg onpress={digit("8")}>8</button></grid-item>
<grid-item><button size=lg onpress={digit("9")}>9</button></grid-item>
<grid-item><button size=lg variant=solid color=orange onpress={operate("×")}>×</button></grid-item>
<grid-item><button size=lg onpress={digit("4")}>4</button></grid-item>
<grid-item><button size=lg onpress={digit("5")}>5</button></grid-item>
<grid-item><button size=lg onpress={digit("6")}>6</button></grid-item>
<grid-item><button size=lg variant=solid color=orange onpress={operate("−")}>−</button></grid-item>
<grid-item><button size=lg onpress={digit("1")}>1</button></grid-item>
<grid-item><button size=lg onpress={digit("2")}>2</button></grid-item>
<grid-item><button size=lg onpress={digit("3")}>3</button></grid-item>
<grid-item><button size=lg variant=solid color=orange onpress={operate("+")}>+</button></grid-item>
<grid-item span=2><button size=lg onpress={digit("0")}>0</button></grid-item>
<grid-item><button size=lg onpress={seq(set(cur, fresh ? "0." : cur.includes(".") ? cur : cur + "."), set(fresh, false))}>.</button></grid-item>
<grid-item><button size=lg variant=solid onpress={seq(set(cur, op === "" ? cur : tidy(calc)), set(op, ""), set(prev, 0), set(fresh, true))}>=</button></grid-item>
</grid>
</card>
