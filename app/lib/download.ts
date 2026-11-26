/** Save text (e.g. a CSV statement from the API) as a file in the browser. */
export const downloadText = (
  content: unknown,
  filename: string,
  type = "text/csv;charset=utf-8;",
) => {
  const text =
    typeof content === "string" ? content : JSON.stringify(content, null, 2);
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

/** YYYY-MM-DD in local time, for `from`/`to` query params. */
export const isoDay = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const daysAgo = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
};
