/**
 * A demo installation has made-up people anyone can sign in as. PLANCREST_DEMO=1
 * is for a public one: its settings can't be changed. "open" lets them be, for
 * trying things on your own computer.
 */
export const isDemo = () => Boolean(process.env.PLANCREST_DEMO);
export const isDemoLocked = () => isDemo() && process.env.PLANCREST_DEMO !== "open";

export const DEMO_PEOPLE = [
  { key: "alex", name: "Alex Morgan", email: "alex@plancrest.demo", role: "owner", title: "Founder" },
  { key: "priya", name: "Priya Shah", email: "priya@plancrest.demo", role: "admin", title: "Product Manager" },
  { key: "jordan", name: "Jordan Lee", email: "jordan@plancrest.demo", role: "employee", title: "Frontend Engineer" },
  { key: "sam", name: "Sam Rivera", email: "sam@plancrest.demo", role: "employee", title: "Designer" },
];
