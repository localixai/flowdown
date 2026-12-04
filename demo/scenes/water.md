The boiler is on the roof, and every time I run the water for about 15 minutes before it's hot. What does that cost?
---
Let's count with your numbers: a flow of about 10 l/min, 15 minutes of running, and water at €2 per 1,000 litres. Move the sliders and everything below follows.

<state flow={10} minutes={15} tariff={2} />
<let once={flow * minutes / 1000 * tariff} />

<card>
<title>Water you run off</title>
<slider bind="flow" min=2 max=20 label="Flow" unit="l/min" />
<slider bind="minutes" min=1 max=30 label="Running time" unit="min" />
<input bind="tariff" label="Price per 1,000 litres (€)" />
<divider />
<grid columns=2>
<grid-item><metric label="Water each time" value={flow * minutes} unit="l" /></grid-item>
<grid-item><metric label="Cost each time" value={`€${once.toFixed(2)}`} /></grid-item>
<grid-item><metric label="Water a month" value={(flow * minutes * 30 / 1000).toFixed(2)} unit="m³" /></grid-item>
<grid-item><metric label="Cost a month" value={`€${(once * 30).toFixed(2)}`} /></grid-item>
</grid>
<caption>Cost a month by running time, €</caption>
<chart type=line x="min" y="cost" data={range(0, 31, 5).map(t => ({min: `${t} min`, cost: t * flow * tariff / 1000 * 30}))} />
</card>

{#if minutes > 5}
**But waiting {minutes} minutes for hot water is not normal.** Even with the tank on the roof, it usually takes from a few dozen seconds to a couple of minutes.
{/if}
