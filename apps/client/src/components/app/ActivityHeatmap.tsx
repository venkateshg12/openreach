/** 12 weeks of sends, one square per day, oldest column on the left. */
export default function ActivityHeatmap({ activity }: { activity: Record<string, number> }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(start.getDate() - (7 * 11 + today.getDay()));
  const days: { key: string; count: number; future: boolean }[] = [];
  for (let d = new Date(start); days.length < 84; d.setDate(d.getDate() + 1)) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    days.push({ key, count: activity[key] ?? 0, future: d > today });
  }
  const tone = (n: number) => (n === 0 ? "bg-muted" : n < 2 ? "bg-sky-tag" : n < 4 ? "bg-[#6cc3f2]" : n < 7 ? "bg-[#2ba6e6]" : "bg-[#0b7fc0]");
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: "repeat(12, minmax(0, 1fr))" }}>
        {days.map((d) => (
          <div key={d.key} title={`${d.key}: ${d.count} sent`} className={`aspect-square rounded-[4px] ${d.future ? "bg-transparent" : tone(d.count)}`} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        Less
        {[0, 1, 3, 5, 8].map((n) => <span key={n} className={`size-2.5 rounded-[2px] ${tone(n)}`} />)}
        More
      </div>
    </div>
  );
}
