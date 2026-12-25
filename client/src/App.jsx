import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import FullPageLoader from "./components/FullPageLoader";
import ProtectedRoute from "./components/ProtectedRoute";
import { ConfirmHost } from "./components/ui";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { ChatProvider } from "./contexts/ChatContext";
import { InstanceProvider, useInstance } from "./contexts/InstanceContext";
import { ProjectProvider } from "./contexts/ProjectContext";
import { WorkspaceProvider } from "./contexts/WorkspaceContext";
import { useFeatures } from "./hooks/useFeatures";
import LandingPage from "./pages/LandingPage";
import { nextPath } from "./utils/redirect";

const SetupPage = lazy(() => import("./pages/SetupPage"));
const WelcomePage = lazy(() => import("./pages/WelcomePage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RegisterPage = lazy(() => import("./pages/RegisterPage"));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmailPage"));
const ForgotPasswordPage = lazy(() => import("./pages/ForgotPasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const MyWorkPage = lazy(() => import("./pages/MyWorkPage"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const TaskDetailPage = lazy(() => import("./pages/TaskDetailPage"));
const GoalsPage = lazy(() => import("./pages/GoalsPage"));
const CalendarPage = lazy(() => import("./pages/CalendarPage"));
const ChatChannelsPage = lazy(() => import("./pages/ChatChannelsPage"));
const DocumentsPage = lazy(() => import("./pages/DocumentsPage"));
const TeamPage = lazy(() => import("./pages/dashboard/TeamPage"));
const ActivityPage = lazy(() => import("./pages/dashboard/ActivityPage"));
const WorkloadPage = lazy(() => import("./pages/WorkloadPage"));
const TimesheetPage = lazy(() => import("./pages/TimesheetPage"));
const AIModePage = lazy(() => import("./pages/AIModePage"));
const ProfileSettingsPage = lazy(() => import("./pages/ProfileSettingsPage"));
const WorkspaceSettingsPage = lazy(() => import("./pages/WorkspaceSettingsPage"));
const AdminPage = lazy(() => import("./pages/admin/AdminPage"));
const IntegrationsPage = lazy(() => import("./pages/integrations/IntegrationsPage"));
const IntegrationPage = lazy(() => import("./pages/integrations/IntegrationPage"));
const InvitationHandler = lazy(() => import("./components/InvitationHandler"));
const PrivacyPage = lazy(() => import("./pages/LegalPages").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("./pages/LegalPages").then((m) => ({ default: m.TermsPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage"));

/** A new installation is set up before anything else. */
function AfterSetup() {
  const { config } = useInstance();
  return config?.setupNeeded ? <Navigate to="/setup" replace /> : <Outlet />;
}

/** Pages for people who aren't signed in. */
function SignedOutOnly() {
  const { isAuthenticated, loading } = useAuth();
  // Only people who have used the app here before are worth holding the page for
  if (loading && localStorage.getItem("pc:workspace")) return <FullPageLoader />;
  return isAuthenticated ? <Navigate to={nextPath()} replace /> : <Outlet />;
}

/** The public site introduces PlanCrest. A team's own installation goes straight to sign-in. */
function Front() {
  const { config, failed } = useInstance();
  if (config?.demo || failed) return <LandingPage />;
  return config ? <Navigate to="/login" replace /> : <FullPageLoader />;
}

/** The first page this person can use, given what is turned on. */
function Home() {
  const has = useFeatures();
  if (has("projects")) return <MyWorkPage />;
  const first = [["chat", "/chat"], ["calendar", "/calendar"], ["documents", "/documents"]].find(([key]) => has(key));
  return <Navigate to={first ? first[1] : "/dashboard/team"} replace />;
}

/** Pages of a feature that is off don't exist. */
function Needs({ feature }) {
  return useFeatures()(feature) ? <Outlet /> : <NotFoundPage />;
}

function AdminOnly() {
  return useAuth().user.role === "admin" ? <Outlet /> : <NotFoundPage />;
}

function SetupOnly() {
  const { config, failed } = useInstance();
  if (!config && !failed) return <FullPageLoader />;
  return config?.setupNeeded ? <SetupPage /> : <Navigate to="/" replace />;
}

const TOASTS = { className: "pc-toast", style: { background: "var(--panel)", color: "var(--text)" } };

export default function App() {
  return (
    <InstanceProvider>
      <AuthProvider>
        <WorkspaceProvider>
          <ProjectProvider>
            <ChatProvider>
              <BrowserRouter>
                <Toaster position="bottom-center" toastOptions={TOASTS} />
                <ConfirmHost />
                <Suspense fallback={<FullPageLoader />}>
                  <Routes>
                    <Route path="/setup" element={<SetupOnly />} />
                    <Route path="/privacy" element={<PrivacyPage />} />
                    <Route path="/terms" element={<TermsPage />} />

                    <Route element={<AfterSetup />}>
                      <Route element={<SignedOutOnly />}>
                        <Route path="/" element={<Front />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/verify-email" element={<VerifyEmailPage />} />
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                        <Route path="/reset-password" element={<ResetPasswordPage />} />
                      </Route>
                      <Route path="/welcome/:token" element={<WelcomePage />} />
                      <Route path="/invite/:token" element={<InvitationHandler />} />

                      <Route element={<ProtectedRoute />}>
                        <Route path="/dashboard" element={<Home />} />
                        <Route path="/dashboard/team" element={<TeamPage />} />
                        <Route path="/profile-settings" element={<ProfileSettingsPage />} />
                        <Route path="/workspace-settings" element={<WorkspaceSettingsPage />} />
                        <Route element={<Needs feature="projects" />}>
                          <Route path="/projects" element={<Projects />} />
                          <Route path="/project/:projectId" element={<ProjectDetail />} />
                          <Route path="/project/:projectId/task/:taskId" element={<TaskDetailPage />} />
                          <Route path="/task/:taskId" element={<TaskDetailPage />} />
                          <Route path="/dashboard/activity" element={<ActivityPage />} />
                        </Route>
                        <Route element={<Needs feature="goals" />}><Route path="/goals" element={<GoalsPage />} /></Route>
                        <Route element={<Needs feature="calendar" />}><Route path="/calendar" element={<CalendarPage />} /></Route>
                        <Route element={<Needs feature="chat" />}><Route path="/chat" element={<ChatChannelsPage />} /></Route>
                        <Route element={<Needs feature="documents" />}><Route path="/documents" element={<DocumentsPage />} /></Route>
                        <Route element={<Needs feature="reports" />}><Route path="/workload" element={<WorkloadPage />} /></Route>
                        <Route element={<Needs feature="time" />}><Route path="/timesheet" element={<TimesheetPage />} /></Route>
                        <Route element={<Needs feature="ai" />}><Route path="/ai-mode" element={<AIModePage />} /></Route>
                        <Route element={<Needs feature="integrations" />}>
                          <Route path="/integrations" element={<IntegrationsPage />} />
                          <Route path="/integrations/:provider" element={<IntegrationPage />} />
                        </Route>
                        <Route element={<AdminOnly />}>
                          <Route path="/admin" element={<AdminPage />} />
                          <Route path="/admin/:tab" element={<AdminPage />} />
                        </Route>
                      </Route>
                      <Route path="*" element={<NotFoundPage />} />
                    </Route>

                    {/* Old addresses */}
                    <Route path="/dashboard/tasks" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard/analytics" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard/calendar" element={<Navigate to="/calendar" replace />} />
                    <Route path="/connectors/*" element={<Navigate to="/integrations" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </ChatProvider>
          </ProjectProvider>
        </WorkspaceProvider>
      </AuthProvider>
    </InstanceProvider>
  );
}
