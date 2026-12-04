What does running the water for 15 minutes before it's hot cost me?
---
<state minutes={15} />
<let month={minutes * 10 / 1000 * 2 * 30} />

<card>
<slider bind="minutes" min=1 max=30 label="Running time" unit="min" />
<grid columns=3>
<grid-item><metric label="Water each time" value={minutes * 10} unit="l" /></grid-item>
<grid-item><metric label="Cost a month" value={`€${month.toFixed(2)}`} /></grid-item>
<grid-item><metric label="Cost a year" value={`€${(month * 12).toFixed(0)}`} /></grid-item>
</grid>
<chart type=line x="min" y="cost" data={range(0, 31, 5).map(t => ({min: `${t} min`, cost: t * 10 / 1000 * 2 * 30}))} />
</card>
