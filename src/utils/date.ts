const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;

const pad = (value: number) => String(value).padStart(2, "0");

/** Formats a date as `YYYY-MM-DD` in the server's local time zone. */
export const toDateKey = (date: Date): string =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const isDateKey = (value: unknown): value is string =>
    typeof value === "string" && DATE_KEY_PATTERN.test(value) && !Number.isNaN(fromDateKey(value).getTime());

export const isMonthKey = (value: unknown): value is string =>
    typeof value === "string" && MONTH_KEY_PATTERN.test(value);

export const fromDateKey = (key: string): Date => {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
};

export const addDays = (key: string, days: number): string => {
    const date = fromDateKey(key);
    date.setDate(date.getDate() + days);
    return toDateKey(date);
};

/** Monday of the week that contains `key`. */
export const getWeekStart = (key: string): string => {
    const date = fromDateKey(key);
    const offset = (date.getDay() + 6) % 7;
    return addDays(key, -offset);
};

export const todayKey = (): string => toDateKey(new Date());

export const currentMonthKey = (): string => todayKey().slice(0, 7);
