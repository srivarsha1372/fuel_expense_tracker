interface TooltipEntry {
  name?: string | number
  value?: number | string | ReadonlyArray<number | string>
  color?: string
  dataKey?: string | number | ((obj: unknown) => unknown)
}

/** Recharts custom tooltip; props are injected by Recharts when passed as an element. */
export function ChartTooltip({
  active,
  payload,
  label,
  labelFormatter,
  valueFormatter,
  showTotal,
}: {
  active?: boolean
  payload?: ReadonlyArray<TooltipEntry>
  label?: string | number
  labelFormatter?: (label: string) => string
  valueFormatter: (v: number) => string
  showTotal?: boolean
}) {
  if (!active || !payload?.length) return null
  const rows = payload.filter((p) => typeof p.value === 'number')
  const total = rows.reduce((s, p) => s + (p.value as number), 0)
  return (
    <div className="min-w-36 rounded-md border bg-card px-3 py-2 text-[12px] shadow-lg shadow-black/10">
      <div className="mb-1 font-semibold">{labelFormatter ? labelFormatter(String(label)) : label}</div>
      {rows.map((p) => (
        <div key={String(p.name)} className="flex items-center gap-2 py-0.5">
          <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="tabular ml-auto pl-3 font-semibold">{valueFormatter(p.value as number)}</span>
        </div>
      ))}
      {showTotal && rows.length > 1 && (
        <div className="mt-1 flex border-t pt-1 font-semibold">
          Total <span className="tabular ml-auto">{valueFormatter(total)}</span>
        </div>
      )}
    </div>
  )
}

export const axisTick = { fill: 'var(--chart-axis)', fontSize: 11 }
