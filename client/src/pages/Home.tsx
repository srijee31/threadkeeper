import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  FileText,
  FolderOpen,
  Link2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  createId,
  deleteAttachments,
  formatDate,
  formatFileSize,
  getAttachment,
  handoffsForProject,
  latestHandoffForProject,
  loadWorkspace,
  parseLinkLines,
  saveAttachment,
  saveWorkspace,
  type Handoff,
  type HandoffFile,
  type Project,
  type Workspace,
} from "@/lib/threadkeeper";

type HandoffDraft = {
  task: string;
  progress: string;
  nextAction: string;
  notes: string;
  links: string;
};

const emptyDraft: HandoffDraft = { task: "", progress: "", nextAction: "", notes: "", links: "" };

function ThreadMark({ small = false }: { small?: boolean }) {
  return (
    <span className={`thread-mark${small ? " thread-mark-small" : ""}`} aria-hidden="true">
      <svg viewBox="0 0 36 36" fill="none">
        <path d="M11 11.5c0-2.5 2-4.5 4.5-4.5h5C24.6 7 28 10.4 28 14.5S24.6 22 20.5 22H15" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M25 24.5c0 2.5-2 4.5-4.5 4.5h-5C11.4 29 8 25.6 8 21.5S11.4 14 15.5 14H21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export default function Home() {
  const [workspace, setWorkspace] = useState<Workspace>(() => loadWorkspace());
  const [activeProjectId, setActiveProjectId] = useState(() => {
    try { return localStorage.getItem("threadkeeper.active-project") ?? ""; } catch { return ""; }
  });
  const [projectDialog, setProjectDialog] = useState<Project | "new" | null>(null);
  const [handoffDialog, setHandoffDialog] = useState<Handoff | "new" | null>(null);
  const [resumeHandoff, setResumeHandoff] = useState<Handoff | null>(null);
  const [toast, setToast] = useState("");
  const [filter, setFilter] = useState("");

  const activeProject = workspace.projects.find((project) => project.id === activeProjectId) ?? null;
  const projectHandoffs = useMemo(
    () => activeProject ? handoffsForProject(workspace.handoffs, activeProject.id) : [],
    [activeProject, workspace.handoffs],
  );
  const latest = activeProject ? latestHandoffForProject(workspace.handoffs, activeProject.id) : undefined;
  const filteredHandoffs = projectHandoffs.filter((handoff) => {
    const needle = filter.trim().toLowerCase();
    return !needle || `${handoff.task} ${handoff.progress} ${handoff.nextAction} ${handoff.notes}`.toLowerCase().includes(needle);
  });

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  function updateWorkspace(next: Workspace) {
    setWorkspace(next);
    try { saveWorkspace(next); }
    catch { notify("Could not save. This browser may be out of storage space."); }
  }

  function selectProject(id: string) {
    setActiveProjectId(id);
    try { localStorage.setItem("threadkeeper.active-project", id); } catch { /* optional preference */ }
    setFilter("");
  }

  function saveProject(name: string, editing?: Project) {
    const normalized = name.trim();
    if (!normalized) return;
    if (editing) {
      updateWorkspace({
        ...workspace,
        projects: workspace.projects.map((project) => project.id === editing.id
          ? { ...project, name: normalized, updatedAt: new Date().toISOString() }
          : project),
      });
      notify("Project renamed.");
    } else {
      const now = new Date().toISOString();
      const project = { id: createId(), name: normalized, createdAt: now, updatedAt: now };
      updateWorkspace({ ...workspace, projects: [...workspace.projects, project] });
      selectProject(project.id);
      notify("Project created. Leave yourself a way back.");
    }
    setProjectDialog(null);
  }

  async function removeProject(project: Project) {
    if (!window.confirm(`Delete “${project.name}” and all its saved handoffs? This cannot be undone.`)) return;
    const removed = workspace.handoffs.filter((handoff) => handoff.projectId === project.id);
    try { await deleteAttachments(removed.flatMap((handoff) => handoff.files.map((file) => file.id))); } catch { /* metadata removal should still proceed */ }
    const projects = workspace.projects.filter((item) => item.id !== project.id);
    const handoffs = workspace.handoffs.filter((item) => item.projectId !== project.id);
    updateWorkspace({ ...workspace, projects, handoffs });
    if (activeProjectId === project.id) selectProject(projects[0]?.id ?? "");
    setProjectDialog(null);
    notify("Project deleted.");
  }

  async function saveHandoff(draft: HandoffDraft, pendingFiles: File[], removedFileIds: string[], editing?: Handoff) {
    if (!activeProject) return;
    const parsedLinks = parseLinkLines(draft.links);
    if (parsedLinks.invalid.length) throw new Error(`Check this link: ${parsedLinks.invalid[0]}`);
    const addedFiles: HandoffFile[] = [];
    for (const file of pendingFiles) addedFiles.push(await saveAttachment(file));
    const keptFiles = (editing?.files ?? []).filter((file) => !removedFileIds.includes(file.id));
    const now = new Date().toISOString();
    const handoff: Handoff = {
      id: editing?.id ?? createId(),
      projectId: activeProject.id,
      task: draft.task.trim(),
      progress: draft.progress.trim(),
      nextAction: draft.nextAction.trim(),
      notes: draft.notes.trim(),
      links: parsedLinks.links,
      files: [...keptFiles, ...addedFiles],
      createdAt: editing?.createdAt ?? now,
      updatedAt: now,
    };
    const handoffs = editing
      ? workspace.handoffs.map((item) => item.id === editing.id ? handoff : item)
      : [handoff, ...workspace.handoffs];
    updateWorkspace({ ...workspace, handoffs });
    try { await deleteAttachments(removedFileIds); } catch { /* stale blob cleanup is non-blocking */ }
    setHandoffDialog(null);
    notify(editing ? "Handoff updated." : "Handoff saved. Your place is held.");
  }

  async function removeHandoff(handoff: Handoff) {
    if (!window.confirm("Delete this saved handoff?")) return;
    try { await deleteAttachments(handoff.files.map((file) => file.id)); } catch { /* remove metadata regardless */ }
    updateWorkspace({ ...workspace, handoffs: workspace.handoffs.filter((item) => item.id !== handoff.id) });
    if (resumeHandoff?.id === handoff.id) setResumeHandoff(null);
    notify("Handoff deleted.");
  }

  async function downloadFile(file: HandoffFile) {
    try {
      const blob = await getAttachment(file.id);
      if (!blob) { notify("This file is no longer in local storage."); return; }
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify("Could not open this local file.");
    }
  }

  async function copyNextAction(action: string) {
    try {
      await navigator.clipboard.writeText(action);
      notify("Next action copied.");
    } catch {
      notify("Clipboard access is unavailable in this browser.");
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Threadkeeper home">
          <ThreadMark />
          <span className="brand-word">threadkeeper<span className="brand-period">.</span></span>
        </a>

        <div className="sidebar-label-row">
          <span className="sidebar-label">YOUR PROJECTS</span>
          <button className="icon-button add-project-icon" onClick={() => setProjectDialog("new")} aria-label="Create project" title="Create project"><Plus size={16} /></button>
        </div>

        {workspace.projects.length ? (
          <div className="project-list">
            {workspace.projects.map((project, index) => {
              const count = workspace.handoffs.filter((handoff) => handoff.projectId === project.id).length;
              return (
                <div className={`project-row${project.id === activeProjectId ? " is-active" : ""}`} key={project.id}>
                  <button className="project-select" onClick={() => selectProject(project.id)}>
                    <span className={`project-dot dot-${index % 4}`} />
                    <span className="project-name">{project.name}</span>
                    <span className="project-count">{count || "—"}</span>
                  </button>
                  <button className="project-actions" aria-label={`Edit ${project.name}`} title="Project options" onClick={() => setProjectDialog(project)}><MoreHorizontal size={16} /></button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="sidebar-empty">Your projects will live here.</div>
        )}

        <button className="new-project-link" onClick={() => setProjectDialog("new")}><Plus size={15} /> New project</button>

        <div className="sidebar-bottom">
          <div className="storage-card">
            <span className="storage-icon"><FolderOpen size={16} /></span>
            <span><strong>Saved on this device</strong><small>Your notes stay in this browser.</small></span>
            <span className="storage-indicator" aria-label="Local storage active" />
          </div>
          <div className="sidebar-footer"><span className="footer-mark">T</span><span>Made for finding your way back.</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>{activeProject?.name ?? "Your work"}</strong></div>
          <div className="topbar-actions">
            <span className="local-badge"><span /> Local only</span>
            {activeProject && <button className="button button-primary button-small" onClick={() => setHandoffDialog("new")}><Plus size={15} /> Save a handoff</button>}
          </div>
        </header>

        {activeProject ? (
          <div className="dashboard-content">
            <div className="page-heading">
              <div className="eyebrow"><span className="eyebrow-line" /> YOUR WORK, HELD IN PLACE</div>
              <div className="heading-row">
                <div><h1>{activeProject.name}</h1><p className="page-subtitle">A clear way back into the work.</p></div>
                <button className="button button-outline edit-project-button" onClick={() => setProjectDialog(activeProject)}><Pencil size={14} /> Edit project</button>
              </div>
            </div>

            <div className="workspace-grid">
              <section className="history-column" aria-label="Handoff history">
                <div className="section-heading">
                  <div><span className="section-kicker">THE THREAD SO FAR</span><h2>Handoff history <span className="count-pill">{projectHandoffs.length}</span></h2></div>
                  <div className="history-tools">
                    {projectHandoffs.length > 2 && <input className="search-input" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Find in handoffs" aria-label="Search handoffs" />}
                    <button className="text-button" onClick={() => setHandoffDialog("new")}><Plus size={15} /> New handoff</button>
                  </div>
                </div>
                {filteredHandoffs.length ? (
                  <div className="timeline">
                    {filteredHandoffs.map((handoff, index) => (
                      <article className={`handoff-row${index === 0 ? " latest-row" : ""}`} key={handoff.id}>
                        <div className="timeline-rail"><span className="timeline-node">{index === 0 ? <span /> : <Clock3 size={13} />}</span>{index < filteredHandoffs.length - 1 && <span className="timeline-stem" />}</div>
                        <div className="handoff-card">
                          <div className="handoff-card-top"><div className="handoff-date"><span>{index === 0 ? "MOST RECENT" : "SAVED"}</span><time>{formatDate(handoff.updatedAt)}</time></div><div className="card-actions"><button className="icon-button" onClick={() => setHandoffDialog(handoff)} aria-label="Edit handoff"><Pencil size={15} /></button><button className="icon-button danger-icon" onClick={() => void removeHandoff(handoff)} aria-label="Delete handoff"><Trash2 size={15} /></button></div></div>
                          <h3>{handoff.task}</h3>
                          {handoff.progress && <p className="handoff-progress">{handoff.progress}</p>}
                          <div className="next-action-inline"><span className="next-arrow"><ArrowRight size={14} /></span><span><small>NEXT UP</small>{handoff.nextAction}</span></div>
                          {(handoff.links.length > 0 || handoff.files.length > 0) && <div className="attachment-summary">{handoff.links.length > 0 && <span><Link2 size={13} /> {handoff.links.length} {handoff.links.length === 1 ? "link" : "links"}</span>}{handoff.files.length > 0 && <span><Paperclip size={13} /> {handoff.files.length} {handoff.files.length === 1 ? "file" : "files"}</span>}</div>}
                          <button className="card-resume-link" onClick={() => setResumeHandoff(handoff)}>Open this handoff <ArrowUpRight size={14} /></button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="history-empty">
                    <div className="empty-icon"><FileText size={22} /></div>
                    <h3>{filter ? "No matching handoffs" : "The first page is yours"}</h3>
                    <p>{filter ? "Try another search, or clear the text to see every handoff." : "Save a quick note about where you are and what you’ll do next. Future-you will thank you."}</p>
                    {!filter && <button className="button button-primary" onClick={() => setHandoffDialog("new")}><Plus size={16} /> Save your first handoff</button>}
                  </div>
                )}
              </section>

              <aside className="resume-column" aria-label="Resume card">
                <div className="resume-panel">
                  <div className="resume-panel-top"><span className="section-kicker">WHEN YOU COME BACK</span><span className="resume-sparkle"><Sparkles size={15} /></span></div>
                  {latest ? (
                    <>
                      <div className="resume-overline"><span className="resume-status-dot" /> YOUR LATEST THREAD</div>
                      <h2 className="resume-title">{latest.task}</h2>
                      <p className="resume-date">Last here {formatDate(latest.updatedAt)}</p>
                      {latest.progress && <div className="resume-context"><span className="mini-label">WHERE YOU LEFT OFF</span><p>{latest.progress}</p></div>}
                      <div className="resume-next"><span className="mini-label">YOUR NEXT MOVE</span><div className="resume-next-content"><span className="next-arrow"><ArrowRight size={15} /></span><p>{latest.nextAction}</p></div></div>
                      <button className="button button-primary resume-button" onClick={() => setResumeHandoff(latest)}>Resume this thread <ArrowRight size={16} /></button>
                      <div className="resume-footnote"><Check size={13} /> Saved just for you, on this device</div>
                    </>
                  ) : (
                    <div className="resume-empty">
                      <div className="resume-empty-art"><span className="paper-line one" /><span className="paper-line two" /><span className="paper-line three" /><ArrowRight size={19} /></div>
                      <h3>A place to pick up from.</h3>
                      <p>Your newest handoff will appear here with the next step ready to go.</p>
                      <button className="text-button" onClick={() => setHandoffDialog("new")}><Plus size={15} /> Save your first handoff</button>
                    </div>
                  )}
                </div>
                <div className="gentle-reminder"><span className="reminder-mark">“</span><p>You don’t have to remember where you left off. That’s what this is for.</p></div>
              </aside>
            </div>
          </div>
        ) : (
          <div className="welcome-page">
            <div className="welcome-content">
              <div className="welcome-mark"><ThreadMark /></div>
              <div className="eyebrow"><span className="eyebrow-line" /> A QUIETER WAY TO RETURN</div>
              <h1>Pick up where<br />you left off<span className="heading-period">.</span></h1>
              <p className="welcome-copy">Projects have a way of pulling you away. Leave yourself a small trail back—what you were doing, what’s next, and the things you’ll need.</p>
              <button className="button button-primary welcome-cta" onClick={() => setProjectDialog("new")}><Plus size={17} /> Create your first project <ArrowRight size={16} /></button>
              <div className="welcome-steps"><div><span>01</span><p>Make a home for the work</p></div><div><span>02</span><p>Save a handoff when you pause</p></div><div><span>03</span><p>Return without starting over</p></div></div>
              <div className="welcome-local"><span className="storage-indicator" /> Your notes stay in this browser. No account needed.</div>
            </div>
            <div className="welcome-illustration" aria-hidden="true"><div className="illustration-orbit orbit-one" /><div className="illustration-orbit orbit-two" /><div className="paper-stack"><div className="paper-back" /><div className="paper-front"><span className="paper-eyebrow">A NOTE TO FUTURE ME</span><span className="paper-rule wide" /><span className="paper-rule" /><span className="paper-note-icon"><ArrowRight size={18} /></span><span className="paper-rule short" /><span className="paper-date">WHEN I COME BACK</span></div><span className="paper-pin" /></div><span className="doodle-star star-a">✳</span><span className="doodle-star star-b">✳</span><span className="doodle-dot" /></div>
          </div>
        )}
      </main>

      {projectDialog && <ProjectDialog key={projectDialog === "new" ? "new-project" : projectDialog.id} project={projectDialog === "new" ? undefined : projectDialog} onClose={() => setProjectDialog(null)} onSave={saveProject} onDelete={removeProject} />}
      {handoffDialog && activeProject && <HandoffDialog key={handoffDialog === "new" ? "new-handoff" : handoffDialog.id} handoff={handoffDialog === "new" ? undefined : handoffDialog} projectName={activeProject.name} onClose={() => setHandoffDialog(null)} onSave={saveHandoff} />}
      {resumeHandoff && <ResumeDialog handoff={resumeHandoff} projectName={workspace.projects.find((project) => project.id === resumeHandoff.projectId)?.name ?? "Project"} onClose={() => setResumeHandoff(null)} onEdit={() => { setHandoffDialog(resumeHandoff); setResumeHandoff(null); }} onCopy={() => void copyNextAction(resumeHandoff.nextAction)} onDownload={downloadFile} />}
      {toast && <div className="toast-message" role="status"><Check size={15} /> {toast}</div>}
    </div>
  );
}

function ProjectDialog({ project, onClose, onSave, onDelete }: {
  project?: Project;
  onClose: () => void;
  onSave: (name: string, project?: Project) => void;
  onDelete: (project: Project) => void;
}) {
  const [name, setName] = useState(project?.name ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(name, project);
  }
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dialog project-dialog" role="dialog" aria-modal="true" aria-labelledby="project-dialog-title">
        <div className="dialog-top"><span className="dialog-icon"><FolderOpen size={18} /></span><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <span className="section-kicker">A HOME FOR YOUR WORK</span>
        <h2 id="project-dialog-title">{project ? "Name this project" : "Start a new project"}</h2>
        <p className="dialog-description">Give it a name you’ll recognize when it’s time to return.</p>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="project-name">Project name</label>
          <input ref={inputRef} id="project-name" className="text-field" autoFocus maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Portfolio refresh" required />
          <div className="dialog-footer">{project ? <button type="button" className="button button-quiet-danger" onClick={() => onDelete(project)}><Trash2 size={15} /> Delete project</button> : <span />}
            <div><button type="button" className="button button-ghost" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={!name.trim()}>{project ? "Save changes" : "Create project"}<ArrowRight size={15} /></button></div>
          </div>
        </form>
      </section>
    </div>
  );
}

function HandoffDialog({ handoff, projectName, onClose, onSave }: {
  handoff?: Handoff;
  projectName: string;
  onClose: () => void;
  onSave: (draft: HandoffDraft, pendingFiles: File[], removedFileIds: string[], editing?: Handoff) => Promise<void>;
}) {
  const [draft, setDraft] = useState<HandoffDraft>(handoff ? {
    task: handoff.task,
    progress: handoff.progress,
    nextAction: handoff.nextAction,
    notes: handoff.notes,
    links: handoff.links.join("\n"),
  } : emptyDraft);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const keptFiles = (handoff?.files ?? []).filter((file) => !removedFileIds.includes(file.id));
  const parsedLinks = parseLinkLines(draft.links);

  function change(field: keyof HandoffDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    if (error) setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.task.trim() || !draft.nextAction.trim()) return;
    if (parsedLinks.invalid.length) { setError(`Please check “${parsedLinks.invalid[0]}” — links should start with a website address.`); return; }
    setSaving(true);
    setError("");
    try { await onSave(draft, pendingFiles, removedFileIds, handoff); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Something went wrong while saving."); setSaving(false); }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}>
      <section className="dialog handoff-dialog" role="dialog" aria-modal="true" aria-labelledby="handoff-dialog-title">
        <div className="dialog-top"><div><span className="section-kicker">{projectName.toUpperCase()} · HANDOFF</span><h2 id="handoff-dialog-title">{handoff ? "Pick up this thread" : "Leave yourself a way back"}</h2><p className="dialog-description">A few details now can save you a lot of remembering later.</p></div><button className="icon-button" onClick={onClose} aria-label="Close" disabled={saving}><X size={18} /></button></div>
        <form onSubmit={submit}>
          <label className="field-label" htmlFor="handoff-task">What were you working on? <span>Required</span></label>
          <input id="handoff-task" className="text-field" autoFocus maxLength={120} value={draft.task} onChange={(event) => change("task", event.target.value)} placeholder="e.g. Drafting the homepage" required />
          <label className="field-label" htmlFor="handoff-progress">Where did you leave off? <span>Optional</span></label>
          <textarea id="handoff-progress" className="text-field textarea-short" rows={2} maxLength={500} value={draft.progress} onChange={(event) => change("progress", event.target.value)} placeholder="The last thing you did, or a detail worth remembering…" />
          <label className="field-label" htmlFor="handoff-next">Your next move <span>Required</span></label>
          <textarea id="handoff-next" className="text-field textarea-next" rows={2} maxLength={300} value={draft.nextAction} onChange={(event) => change("nextAction", event.target.value)} placeholder="A specific first step for when you come back" required />
          <label className="field-label" htmlFor="handoff-notes">Notes for future you <span>Optional</span></label>
          <textarea id="handoff-notes" className="text-field textarea-short" rows={3} maxLength={2000} value={draft.notes} onChange={(event) => change("notes", event.target.value)} placeholder="Decisions, questions, useful context…" />
          <label className="field-label" htmlFor="handoff-links">Useful links <span>Optional · one per line</span></label>
          <textarea id="handoff-links" className="text-field textarea-links" rows={2} maxLength={2000} value={draft.links} onChange={(event) => change("links", event.target.value)} placeholder="docs.example.com/brief" />
          {(keptFiles.length > 0 || pendingFiles.length > 0) && <div className="file-list">{keptFiles.map((file) => <div className="file-chip" key={file.id}><Paperclip size={13} /><span>{file.name}<small>{formatFileSize(file.size)}</small></span><button type="button" onClick={() => setRemovedFileIds((ids) => [...ids, file.id])} aria-label={`Remove ${file.name}`}><X size={14} /></button></div>)}{pendingFiles.map((file, index) => <div className="file-chip" key={`${file.name}-${index}`}><Paperclip size={13} /><span>{file.name}<small>{formatFileSize(file.size)} · ready to save</small></span><button type="button" onClick={() => setPendingFiles((files) => files.filter((_, i) => i !== index))} aria-label={`Remove ${file.name}`}><X size={14} /></button></div>)}</div>}
          <input ref={fileInputRef} type="file" multiple className="visually-hidden" onChange={(event) => { setPendingFiles((files) => [...files, ...Array.from(event.target.files ?? [])]); event.target.value = ""; }} />
          <button type="button" className="attach-button" onClick={() => fileInputRef.current?.click()}><Paperclip size={15} /> Attach files <span>Stored in this browser</span></button>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="dialog-footer"><span className="local-note"><span className="storage-indicator" /> Saved only on this device</span><div><button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="button button-primary" disabled={saving || !draft.task.trim() || !draft.nextAction.trim()}>{saving ? "Saving…" : handoff ? "Save changes" : "Save handoff"}<Check size={15} /></button></div></div>
        </form>
      </section>
    </div>
  );
}

function ResumeDialog({ handoff, projectName, onClose, onEdit, onCopy, onDownload }: {
  handoff: Handoff;
  projectName: string;
  onClose: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onDownload: (file: HandoffFile) => void;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="dialog resume-dialog" role="dialog" aria-modal="true" aria-labelledby="resume-dialog-title">
        <div className="dialog-top"><span className="section-kicker">{projectName.toUpperCase()} · YOUR WAY BACK</span><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
        <div className="resume-dialog-mark"><ThreadMark small /></div>
        <h2 id="resume-dialog-title">You're back at<br /><em>{handoff.task}</em></h2>
        <p className="resume-dialog-date">You left this note {formatDate(handoff.updatedAt)}.</p>
        {handoff.progress && <div className="resume-detail"><span className="mini-label">WHERE YOU LEFT OFF</span><p>{handoff.progress}</p></div>}
        <div className="resume-dialog-next"><span className="mini-label">START HERE</span><div><span className="next-arrow"><ArrowRight size={16} /></span><p>{handoff.nextAction}</p></div><button className="copy-action" onClick={onCopy}><Copy size={14} /> Copy next step</button></div>
        {handoff.notes && <div className="resume-detail"><span className="mini-label">NOTES FOR FUTURE YOU</span><p className="pre-wrap">{handoff.notes}</p></div>}
        {(handoff.links.length > 0 || handoff.files.length > 0) && <div className="resume-attachments"><span className="mini-label">YOUR MATERIALS</span>{handoff.links.map((link) => <a key={link} href={link} target="_blank" rel="noreferrer"><Link2 size={14} />{displayUrl(link)}<ArrowUpRight size={13} /></a>)}{handoff.files.map((file) => <button key={file.id} onClick={() => onDownload(file)}><Paperclip size={14} />{file.name}<span>{formatFileSize(file.size)}</span><ArrowDownToLine size={13} /></button>)}</div>}
        <div className="dialog-footer resume-dialog-footer"><button className="button button-ghost" onClick={onEdit}><Pencil size={14} /> Edit handoff</button><button className="button button-primary" onClick={onClose}>I'm ready <ArrowRight size={15} /></button></div>
      </section>
    </div>
  );
}

function displayUrl(value: string): string {
  try { return new URL(value).hostname.replace(/^www\./, ""); } catch { return value; }
}
