import { Button, EmptyState } from "./ui";

export default function Unreachable({ onRetry }) {
  return (
    <main className="pc-loader still">
      <EmptyState title="Can't reach PlanCrest" action={<Button variant="primary" onClick={onRetry}>Try again</Button>} />
    </main>
  );
}
