import { Link } from "react-router-dom";
import { BrandFooter, BrandNav } from "../components/brand/BrandNav";
import { REPO_URL } from "../config/site";
import { useInstance } from "../contexts/InstanceContext";

const MOMENTS = [
  { image: "task", title: "Open a task without losing the board", alt: "A task open in a panel beside the project board", text: "Subtasks, comments, time and what it's waiting on, all in one panel." },
  { image: "mywork", title: "Start with what's due", alt: "Tasks grouped into overdue, today and the next seven days", text: "Open tasks from every project, soonest first." },
  { image: "timeline", title: "Every date on one timeline", alt: "A project timeline with a bar for each task", text: "Each task from its start to its due date, with today marked." },
];

const FACTS = [
  ["Your database", "Work lives in your own MongoDB. There is no PlanCrest cloud."],
  ["Your choice of AI", "The assistant stays off until you add a key for a provider you picked."],
  ["Your code", "MIT licensed, with a documented API."],
];

/** A real screenshot of the app, in the visitor's theme. */
function Shot({ image, alt, eager = false }) {
  const { theme } = document.documentElement.dataset;
  return <img className="br-shot" src={`/landing/${image}-${theme}.webp`} alt={alt} width={1920} height={1020} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} />;
}

export default function LandingPage() {
  const demo = Boolean(useInstance().config?.demo);
  return (
    <div className="br">
      <BrandNav />
      <main id="main" className="br-wrap">
        <section className="br-hero">
          <h1>Project management you host yourself</h1>
          <p>Boards, timelines, chat, calendar and time tracking for your team, running on your own server.</p>
          <div className="br-actions">
            <Link to={demo ? "/login" : "/register"} className="br-btn primary">{demo ? "Try the demo" : "Get started"}</Link>
            <a href="#run" className="br-btn">Run your own</a>
          </div>
          <Shot eager image="board" alt="A project board with tasks in progress, in review and done" />
        </section>

        <section className="br-facts" aria-label="Why self-host">
          {FACTS.map(([title, text]) => (
            <div key={title}><h2>{title}</h2><p>{text}</p></div>
          ))}
        </section>

        {MOMENTS.map((m) => (
          <section key={m.image} className="br-moment">
            <div><h2>{m.title}</h2><p>{m.text}</p></div>
            <Shot image={m.image} alt={m.alt} />
          </section>
        ))}

        <section className="br-final" id="run">
          <h2>Run your own</h2>
          <pre tabIndex={0}><code>{`git clone ${REPO_URL}\ncd PlanCrest\ndocker compose up -d --build\ndocker compose logs app`}</code></pre>
          <p>The log shows the address and setup code. <a href={`${REPO_URL}/blob/main/docs/DEPLOYMENT.md`}>HTTPS, Railway and updates</a></p>
        </section>
      </main>
      <BrandFooter />
    </div>
  );
}
