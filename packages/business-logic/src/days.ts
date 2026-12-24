const INDIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
/** The date in India at a moment, as 2027-01-18. KALA counts days there, whatever the phone's own time zone. */
export const indiaDay = (at: number | string) => INDIA.format(new Date(at));
/** Days as whole numbers, for adding and comparing. */
export const dayNumber = (day: string) => Date.parse(day) / 86_400_000;
