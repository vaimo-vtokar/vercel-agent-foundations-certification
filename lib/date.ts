const DAY_MS = 24 * 60 * 60 * 1000;

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_YEAR = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function formatRange(range: { from: string; to: string }) {
  return `${DAY.format(new Date(range.from))} – ${DAY_YEAR.format(new Date(range.to))}`;
}

export function adminCalendar(today: string) {
  const now = new Date(`${today}T00:00:00Z`);
  const daysAgo = (n: number) => {
    return isoDay(new Date(now.getTime() - n * DAY_MS));
  };
  const sinceMonday = (now.getUTCDay() + 6) % 7;
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();

  return `## CALENDAR (UTC, weeks start on Monday)
- today: ${today}
- yesterday: ${daysAgo(1)}
- this week: ${daysAgo(sinceMonday)} to ${today}
- last week: ${daysAgo(sinceMonday + 7)} to ${daysAgo(sinceMonday + 1)}
- this month: ${isoDay(new Date(Date.UTC(year, month, 1)))} to ${today}
- last month: ${isoDay(new Date(Date.UTC(year, month - 1, 1)))} to ${isoDay(new Date(Date.UTC(year, month, 0)))}
- last 7 days: ${daysAgo(6)} to ${today}
- last 30 days: ${daysAgo(29)} to ${today}
`;
}
