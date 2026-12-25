/** Turn a CSV export from Jira, Trello, Asana or a spreadsheet into task fields. */

export const MAX_ROWS = 500;

// The column names those tools use, most specific first
const COLUMNS = {
  title: ["summary", "title", "card name", "task name", "name"],
  description: ["description", "card description", "notes"],
  status: ["status", "list name", "section/column", "section"],
  priority: ["priority"],
  dueDate: ["due date", "due", "duedate"],
  assignee: ["assignee email", "assignee", "members"],
};

export const parseCsv = (text) => {
  const rows = [[]];
  let cell = "";
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[(i += 1)];
      else quoted = false;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === ",") {
      rows.at(-1).push(cell);
      cell = "";
    } else if (char === "\n") {
      rows.at(-1).push(cell.replace(/\r$/, ""));
      rows.push([]);
      cell = "";
    } else cell += char;
  }
  rows.at(-1).push(cell.replace(/\r$/, ""));
  return rows.filter((row) => row.some((value) => value.trim()));
};

export const toStatus = (value) => {
  const text = value.toLowerCase();
  if (/cancel|won't|wont/.test(text)) return "cancelled";
  if (/block/.test(text)) return "blocked";
  if (/review|qa|testing/.test(text)) return "in_review";
  if (/progress|doing/.test(text)) return "in_progress";
  if (/done|closed|resolved|complete/.test(text)) return "done";
  if (/backlog/.test(text)) return "backlog";
  return "todo";
};

export const toPriority = (value) => {
  if (/highest|high|urgent|critical|blocker/i.test(value)) return "high";
  if (/low|trivial|minor/i.test(value)) return "low";
  return "medium";
};

export const toDate = (value) => {
  // Jira writes 25/Dec/26, which Date can't read
  const jira = value.match(/^(\d{1,2})\/([A-Za-z]{3})\/(\d{2}|\d{4})\b/);
  const date = new Date(jira ? `${jira[1]} ${jira[2]} ${jira[3].length === 2 ? "20" : ""}${jira[3]} 12:00 UTC` : value);
  return value && !Number.isNaN(date.getTime()) ? date : undefined;
};

/** `null` when no column holds titles. */
export const readTaskRows = (text) => {
  const [header = [], ...lines] = parseCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([field, options]) => [field, names.indexOf(options.find((n) => names.includes(n)))]));
  if (at.title < 0) return null;

  return lines
    .map((line) => {
      const value = (field) => (at[field] < 0 ? "" : (line[at[field]] ?? "").trim());
      return {
        title: value("title").slice(0, 200),
        description: value("description").slice(0, 5000),
        status: toStatus(value("status")),
        priority: toPriority(value("priority")),
        dueDate: toDate(value("dueDate")),
        emails: value("assignee").toLowerCase().match(/[^\s,;<>()]+@[^\s,;<>()]+/g) || [],
      };
    })
    .filter((row) => row.title);
};
