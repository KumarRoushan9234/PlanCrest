import { CalendarDays, CircleCheck, FileText, FolderKanban, MessageSquare, Plug, Sparkles, Users } from "lucide-react";

/** Sidebar. `match` lists the paths that show an item as active, `feature` what has to be turned on. */
export const NAV = [
  { label: "My work", to: "/dashboard", icon: CircleCheck, match: ["/dashboard"], exact: true, feature: "projects" },
  { label: "Projects", to: "/projects", icon: FolderKanban, match: ["/projects", "/project", "/goals"], feature: "projects" },
  { label: "Calendar", to: "/calendar", icon: CalendarDays, match: ["/calendar"], feature: "calendar" },
  { label: "Chat", to: "/chat", icon: MessageSquare, match: ["/chat"], badge: "chat", feature: "chat" },
  { label: "Documents", to: "/documents", icon: FileText, match: ["/documents"], feature: "documents" },
  { label: "Assistant", to: "/ai-mode", icon: Sparkles, match: ["/ai-mode"], feature: "ai" },
  { label: "Team", to: "/dashboard/team", icon: Users, match: ["/dashboard/team", "/workload", "/timesheet", "/dashboard/activity"] },
  { label: "Integrations", to: "/integrations", icon: Plug, match: ["/integrations"], feature: "integrations" },
];

export const PROJECT_TABS = [
  { label: "Projects", to: "/projects", feature: "projects" },
  { label: "Goals", to: "/goals", feature: "goals" },
];

export const TEAM_TABS = [
  { label: "Members", to: "/dashboard/team" },
  { label: "Workload", to: "/workload", feature: "reports" },
  { label: "Timesheet", to: "/timesheet", feature: "time" },
  { label: "Activity", to: "/dashboard/activity", feature: "projects" },
];

export const isActive = (item, pathname) => item.match.some((path) => pathname === path || (!item.exact && pathname.startsWith(`${path}/`)));
