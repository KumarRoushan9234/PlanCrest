import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, readTaskRows, toDate } from "../utils/csvImport.js";

describe("CSV import", () => {
  it("reads quoted cells with commas, quotes and line breaks", () => {
    assert.deepEqual(parseCsv('a,b\r\n"one, two","say ""hi""\nagain"\r\n'), [["a", "b"], ["one, two", 'say "hi"\nagain']]);
  });

  it("maps a Jira export", () => {
    const [task] = readTaskRows("Summary,Status,Priority,Due date,Assignee\nFix login,In Review,Highest,25/Dec/26 10:00 AM,sam@example.com\n");
    assert.equal(task.title, "Fix login");
    assert.equal(task.status, "in_review");
    assert.equal(task.priority, "high");
    assert.equal(task.dueDate.toISOString().slice(0, 10), "2026-12-25");
    assert.deepEqual(task.emails, ["sam@example.com"]);
  });

  it("maps a Trello export and skips rows without a title", () => {
    const rows = readTaskRows("Card Name,Card Description,List Name\nShip it,Soon,Doing\n,empty,Done\n");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, "in_progress");
    assert.equal(rows[0].description, "Soon");
  });

  it("refuses a file without a title column, and ignores unreadable dates", () => {
    assert.equal(readTaskRows("colour,size\nred,2\n"), null);
    assert.equal(toDate("sometime"), undefined);
    assert.equal(toDate(""), undefined);
  });
});
