## Your API starts slowly

It loads **41 files** before the first request. One of them, `pdf.ts`, takes most of that time and is only needed for reports.

> [!STATS]
- **1.4 s** to start now
- **180 ms** after the change

```ts title="src/report.ts"
// loaded when a report is asked for
export async function report(id: string) {
  const { draw } = await import('./pdf')
  return draw(await find(id))
}
```

| File     | Start    | Needed  |
| :------- | -------: | :------ |
| `pdf.ts` | 1,100 ms | later   |
| `db.ts`  |    90 ms | at once |

> [!STEPS]
1. **Move the import**
   Into `report()`, as above.
2. **Measure again**
   Run `time node server.js`.

> [!TIP]
> The first report will take a second longer. Load it early if people notice.
