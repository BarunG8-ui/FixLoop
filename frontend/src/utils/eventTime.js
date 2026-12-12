// Normalize event times for HTML time inputs and the event API (HH:mm).
export function toEventTime(value) {
  if (typeof value !== "string") return "";

  const time = value.trim();
  const meridiem = time.match(/^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(AM|PM)$/i);
  if (meridiem) {
    let hours = Number(meridiem[1]);
    const minutes = Number(meridiem[2]);
    if (hours < 1 || hours > 12 || minutes > 59) return "";
    if (meridiem[3].toUpperCase() === "AM") hours %= 12;
    else hours = (hours % 12) + 12;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  const twentyFourHour = time.match(/^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
  if (!twentyFourHour) return "";
  const hours = Number(twentyFourHour[1]);
  const minutes = Number(twentyFourHour[2]);
  return hours <= 23 && minutes <= 59
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
    : "";
}

export function isEndTimeAfterStart(startTime, endTime) {
  const start = toEventTime(startTime);
  const end = toEventTime(endTime);
  return Boolean(start && end && end > start);
}
