import { AvatarStack, PRIORITY_META, cn } from "../ui";
import StatusSelect from "./StatusSelect";
import { dueInfo } from "./taskDates";

function Row({ task, onOpen, onStatus, showProject }) {
  const due = dueInfo(task);
  return (
    <li className={cn("pc-taskrow", task.status === "done" && "done")}>
      <StatusSelect task={task} onChange={onStatus && ((status) => onStatus(task, status))} />
      <button className="open" onClick={() => onOpen(task)}>
        <span className="key">{task.taskKey}</span>
        <span className="title">{task.title}</span>
        {task.priority === "high" && <span className="pc-tag red">{PRIORITY_META.high.label}</span>}
        {showProject && <span className="project">{task.project?.name}</span>}
        <span className={cn("due", due?.tone)}>{due?.text}</span>
        <AvatarStack users={task.assignees || []} max={2} />
      </button>
    </li>
  );
}

/** Tasks in labelled groups: [{ label, tasks }]. */
export default function TaskList({ groups, onOpen, onStatus, showProject = false }) {
  return (
    <div className="pc-tasklist">
      {groups.map((group) => (
        <section key={group.label} className="pc-taskgroup">
          <h2>{group.label} <span>{group.tasks.length}</span></h2>
          <ul>
            {group.tasks.map((task) => <Row key={task._id} task={task} onOpen={onOpen} onStatus={onStatus} showProject={showProject} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
