import { useParams } from "react-router-dom";
import Layout from "../components/common-afterauth/Layout";
import TaskDetail from "../components/task/TaskDetail";
import { readId } from "../utils/links";

export default function TaskDetailPage() {
  const taskId = readId(useParams().taskId);
  return (
    <Layout>
      <div className="pc-page">
        <TaskDetail key={taskId} taskId={taskId} />
      </div>
    </Layout>
  );
}
