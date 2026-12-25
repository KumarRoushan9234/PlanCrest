import { NavLink, useParams } from "react-router-dom";
import Layout from "../../components/common-afterauth/Layout";
import { PageHead } from "../../components/ui";
import NotFoundPage from "../NotFoundPage";
import AccessTab from "./AccessTab";
import PeopleTab from "./PeopleTab";
import ServicesTab from "./ServicesTab";
import SystemTab from "./SystemTab";

const TABS = [
  { key: "people", label: "People", Tab: PeopleTab },
  { key: "features", label: "Features", Tab: AccessTab },
  { key: "services", label: "Services", Tab: ServicesTab },
  { key: "system", label: "System", Tab: SystemTab },
];

/** Everything about this installation, for the people who run it. */
export default function AdminPage() {
  const { tab = "people" } = useParams();
  const current = TABS.find((t) => t.key === tab);
  if (!current) return <NotFoundPage />;
  return (
    <Layout>
      <div className="pc-page">
        <PageHead title="Admin" />
        <nav className="pc-tabs" aria-label="Admin">
          {TABS.map((t) => <NavLink key={t.key} to={t.key === "people" ? "/admin" : `/admin/${t.key}`} end className={({ isActive }) => (isActive ? "on" : "")}>{t.label}</NavLink>)}
        </nav>
        <current.Tab />
      </div>
    </Layout>
  );
}
