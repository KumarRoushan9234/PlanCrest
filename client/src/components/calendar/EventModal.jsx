import { useEffect, useMemo, useState } from "react";
import { Trash2, Video } from "lucide-react";
import { calendarService } from "../../services";
import { useAuth } from "../../contexts/AuthContext";
import { useProject } from "../../contexts/ProjectContext";
import { useWorkspace } from "../../contexts/WorkspaceContext";
import { useInstance } from "../../contexts/InstanceContext";
import { useFeatures } from "../../hooks/useFeatures";
import { integrationsApi } from "../../services/integrationsApi";
import { Avatar, Badge, Banner, Button, Field, Modal, cn, confirm } from "../ui";
import { CATEGORIES } from "./calendarUtils";

const ANSWERS = { accepted: "Yes", tentative: "Maybe", declined: "No" };

const toLocal = (value, allDay) => {
  const d = new Date(value);
  const shifted = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
  return allDay ? shifted.slice(0, 10) : shifted.slice(0, 16);
};

const blank = (date) => {
  const start = new Date(date);
  start.setHours(Math.max(9, new Date().getHours() + 1), 0, 0, 0);
  return { title: "", description: "", allDay: false, start: toLocal(start), end: toLocal(new Date(start.getTime() + 3600000)), location: "", meetingLink: "", project: "", category: "meeting", attendees: [], sendInvitations: false, syncToGoogleCalendar: false };
};

/** Create, edit, RSVP to and delete a calendar event. */
export default function EventModal({ open, onClose, event, initialDate, onChanged }) {
  const { user } = useAuth();
  const { currentWorkspace, workspaceMembers } = useWorkspace();
  const { projects } = useProject();
  const editing = Boolean(event?._id);
  const [form, setForm] = useState(blank(new Date()));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [google, setGoogle] = useState(false); // is this person's Google Calendar connected?
  const { config } = useInstance();
  const has = useFeatures();
  const workspaceId = currentWorkspace._id;

  useEffect(() => {
    if (!open || editing || !has("integrations")) return;
    integrationsApi
      .catalog(workspaceId)
      .then(({ providers }) => setGoogle(providers.some((p) => p.id === "google_calendar" && p.connections.length > 0)))
      .catch(() => setGoogle(false));
  }, [open, editing, has, workspaceId]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (editing) {
      setForm({
        title: event.title || "",
        description: event.description || "",
        allDay: Boolean(event.allDay),
        start: toLocal(event.startDate, event.allDay),
        end: toLocal(event.endDate, event.allDay),
        location: event.location || "",
        meetingLink: event.meetingLink || "",
        project: event.project?._id || "",
        category: event.category || "meeting",
        attendees: (event.attendees || []).map((a) => a.user?._id).filter(Boolean),
        sendInvitations: false,
        syncToGoogleCalendar: false,
      });
    } else {
      setForm(blank(initialDate || new Date()));
    }
  }, [open, editing, event, initialDate]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const people = useMemo(() => workspaceMembers.map((m) => m.user).filter((u) => u && u._id !== user?._id), [workspaceMembers, user?._id]);
  const myRsvp = event?.attendees?.find((a) => a.user?._id === user?._id);

  const toggleAttendee = (id) => setForm((f) => ({ ...f, attendees: f.attendees.includes(id) ? f.attendees.filter((x) => x !== id) : [...f.attendees, id] }));

  const payload = () => {
    const startDate = new Date(form.allDay ? `${form.start}T00:00:00` : form.start);
    const endDate = new Date(form.allDay ? `${form.end || form.start}T23:59:59` : form.end);
    return {
      title: form.title.trim(),
      description: form.description,
      allDay: form.allDay,
      startDate,
      endDate,
      location: form.location,
      meetingLink: form.meetingLink,
      category: form.category,
      project: form.project || undefined,
      attendees: form.attendees.map((id) => ({ user: id })),
      sendInvitations: form.sendInvitations,
      syncToGoogleCalendar: form.syncToGoogleCalendar,
    };
  };

  const save = async () => {
    const data = payload();
    const problems = {};
    if (!data.title) problems.title = "Give the event a title";
    if (!(data.endDate >= data.startDate)) problems.end = "Ends before it starts";
    if (data.meetingLink && !/^https?:\/\//i.test(data.meetingLink)) problems.meetingLink = "Start with https://";
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setBusy(true);
    try {
      if (editing) await calendarService.updateEvent(event._id, data);
      else await calendarService.createEvent(currentWorkspace._id, data);
      onChanged();
      onClose();
    } catch (err) {
      setErrors({ form: err?.error || "Couldn't save the event" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: `Delete “${event.title}”?`, body: "It is removed for everyone invited." }))) return;
    try {
      await calendarService.deleteEvent(event._id);
      onChanged();
      onClose();
    } catch (err) {
      setErrors({ form: err?.error || "Couldn't delete the event" });
    }
  };

  const respond = async (response) => {
    try {
      await calendarService.respondToEvent(currentWorkspace._id, event._id, response);
      onChanged();
      onClose();
    } catch (err) {
      setErrors({ form: err?.error || "Couldn't save your answer" });
    }
  };

  const allDay = (e) => setForm((f) => ({ ...f, allDay: e.target.checked, start: toLocal(f.start, e.target.checked), end: toLocal(f.end, e.target.checked) }));
  const type = form.allDay ? "date" : "datetime-local";

  return (
    <Modal
      open={open}
      onClose={onClose}
      onSubmit={save}
      title={editing ? "Event" : "New event"}
      size="wide"
      footer={
        <>
          {editing && <Button type="button" variant="danger" icon={Trash2} className="first" onClick={remove}>Delete</Button>}
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{editing ? "Save" : "Create event"}</Button>
        </>
      }
    >
      {errors.form && <Banner tone="error">{errors.form}</Banner>}
      {myRsvp && (
        <Field label="Going?">
          <div className="pc-chips">
            {Object.entries(ANSWERS).map(([value, label]) => <button key={value} type="button" className={cn("pc-chip", myRsvp.response === value && "on")} aria-pressed={myRsvp.response === value} onClick={() => respond(value)}>{label}</button>)}
          </div>
        </Field>
      )}
      <Field label="Title" error={errors.title}><input className="pc-input" autoFocus value={form.title} onChange={set("title")} maxLength={200} /></Field>
      <label className="pc-check"><input type="checkbox" checked={form.allDay} onChange={allDay} /> All day</label>
      <div className="pc-grid pc-cols-2">
        <Field label="Starts"><input type={type} className="pc-input" value={form.start} onChange={set("start")} /></Field>
        <Field label="Ends" error={errors.end}><input type={type} className="pc-input" value={form.end} onChange={set("end")} /></Field>
        <Field label="Type">
          <select className="pc-select" value={form.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
        </Field>
        {projects.length > 0 && (
          <Field label="Project">
            <select className="pc-select" value={form.project} onChange={set("project")}>
              <option value="">None</option>
              {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Location"><input className="pc-input" value={form.location} onChange={set("location")} /></Field>
        <Field label="Meeting link" error={errors.meetingLink}><input type="url" className="pc-input" value={form.meetingLink} onChange={set("meetingLink")} placeholder="https://" /></Field>
      </div>
      <Field label="Description"><textarea className="pc-textarea" value={form.description} onChange={set("description")} /></Field>

      {people.length > 0 && (
        <Field label="People">
          <div className="pc-chips">
            {people.map((p) => (
              <button type="button" key={p._id} className={cn("pc-chip", form.attendees.includes(p._id) && "on")} onClick={() => toggleAttendee(p._id)} aria-pressed={form.attendees.includes(p._id)}>
                <Avatar user={p} size="sm" /> {p.name}
              </button>
            ))}
          </div>
        </Field>
      )}

      {!editing && config?.email && form.attendees.length > 0 && <label className="pc-check"><input type="checkbox" checked={form.sendInvitations} onChange={set("sendInvitations")} /> Email them an invitation</label>}
      {!editing && google && <label className="pc-check"><input type="checkbox" checked={form.syncToGoogleCalendar} onChange={set("syncToGoogleCalendar")} /> Add to my Google Calendar</label>}
      {editing && event.externalProvider === "google" && <Badge tone="blue"><Video size={12} /> Synced with Google Calendar</Badge>}
    </Modal>
  );
}
