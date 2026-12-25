import User from "../models/user.js";
import { logTaskActivity } from "../utils/activityLogger.js";
import { MAX_ROWS, readTaskRows } from "../utils/csvImport.js";
import { createTaskRecord, findDefaultColumn } from "../utils/taskFactory.js";
import { assignPerson } from "../utils/taskPeople.js";
import { applyStatus } from "../utils/taskStatus.js";

/** POST /projects/:projectId/tasks/import { csv } */
export const importTasks = async (req, res) => {
  const rows = readTaskRows(req.body.csv || "");
  if (!rows) return res.status(400).json({ error: "The first row needs a column named Title, Summary, Name or Card Name" });
  if (!rows.length) return res.status(400).json({ error: "There are no tasks in that file" });
  if (rows.length > MAX_ROWS) return res.status(400).json({ error: `Import up to ${MAX_ROWS} tasks at a time; this file has ${rows.length}` });

  const column = await findDefaultColumn(req.project._id);
  if (!column) return res.status(404).json({ error: "This project has no board to import into" });

  const emails = [...new Set(rows.flatMap((row) => row.emails))];
  const people = new Map((await User.find({ email: { $in: emails } }).select("email").lean()).map((u) => [u.email, u._id]));
  const actorId = req.auth._id;

  for (const { emails: assignees, status, ...fields } of rows) {
    const task = await createTaskRecord({ ...fields, project: req.project, column, userId: actorId });
    if (status !== "todo") {
      await applyStatus(task, status, { force: true });
      await task.save();
    }
    logTaskActivity({ task, actorId, action: "created" });
    // Quiet: an import must not send hundreds of notifications. People outside the workspace are skipped.
    for (const email of assignees) {
      if (people.has(email)) await assignPerson({ task, assigneeId: people.get(email), actorId, quiet: true }).catch(() => {});
    }
  }
  res.status(201).json({ success: true, data: { imported: rows.length } });
};
