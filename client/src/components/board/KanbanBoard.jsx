import { useEffect, useState } from "react";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import { AvatarStack, STATUS_META, cn } from "../ui";
import TaskList from "../task/TaskList";
import { dueInfo } from "../task/taskDates";
import { groupByStatus } from "./statusGroups";

const PHONE = "(max-width: 700px)";

const useMedia = (query) => {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatches(list.matches);
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
};

function TaskCard({ task, onOpen, showProject, dragging }) {
  const due = dueInfo(task);
  return (
    <div className={cn("pc-taskcard", dragging && "dragging")} onClick={onOpen}>
      <div className="title">{task.title}</div>
      <div className="meta">
        <span className="pc-mono">{task.taskKey}</span>
        {showProject && <span className="detail">{task.project?.name}</span>}
        {task.priority === "high" && <span className="pc-tag red">High</span>}
        {due && <span className={cn("due", due.tone)}>{due.text}</span>}
        <span className="grow" />
        <AvatarStack users={task.assignees || []} max={3} />
      </div>
    </div>
  );
}

/** Drag tasks between statuses. Empty columns fold away, and phones get a list with status pickers. */
export default function KanbanBoard({ tasks, onMove, onOpen, showProject = false }) {
  const isPhone = useMedia(PHONE);
  const columns = groupByStatus(tasks);

  if (isPhone) return <TaskList groups={columns.filter((c) => c.tasks.length)} onOpen={onOpen} onStatus={onMove} showProject={showProject} />;

  const onDragEnd = ({ destination, source, draggableId }) => {
    if (!destination || destination.droppableId === source.droppableId) return;
    onMove(tasks.find((t) => t._id === draggableId), destination.droppableId);
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="pc-board" style={{ gridTemplateColumns: columns.map((c) => (c.tasks.length ? "minmax(176px, 1fr)" : "48px")).join(" ") }}>
        {columns.map(({ status, label, tasks: items }) => (
          <section key={status} className={cn("pc-col", !items.length && "empty")} aria-label={label}>
            <header>
              <span className="pc-dot" style={{ background: STATUS_META[status].color }} />
              <b>{label}</b>
              {items.length > 0 && <span className="count">{items.length}</span>}
            </header>
            <Droppable droppableId={status}>
              {(provided, snapshot) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className={cn("pc-col-body", snapshot.isDraggingOver && "over")}>
                  {items.map((task, index) => (
                    <Draggable key={task._id} draggableId={task._id} index={index} isDragDisabled={!onMove}>
                      {(drag, state) => (
                        <div
                          ref={drag.innerRef}
                          {...drag.draggableProps}
                          {...drag.dragHandleProps}
                          onKeyDown={(e) => {
                            // Space lifts the card for keyboard moves; Enter opens it
                            if (e.key === "Enter") onOpen(task);
                            else drag.dragHandleProps?.onKeyDown?.(e);
                          }}
                        >
                          <TaskCard task={task} showProject={showProject} dragging={state.isDragging} onOpen={() => onOpen(task)} />
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </section>
        ))}
      </div>
    </DragDropContext>
  );
}
