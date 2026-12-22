export type Project = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type HandoffFile = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
};

export type Handoff = {
  id: string;
  projectId: string;
  task: string;
  progress: string;
  nextAction: string;
  notes: string;
  links: string[];
  files: HandoffFile[];
  createdAt: string;
  updatedAt: string;
};

export type Workspace = {
  version: 1;
  projects: Project[];
  handoffs: Handoff[];
};

export const WORKSPACE_KEY = "threadkeeper.workspace.v1";
const FILE_DB_NAME = "threadkeeper.files.v1";
const FILE_STORE_NAME = "attachments";

export const emptyWorkspace = (): Workspace => ({ version: 1, projects: [], handoffs: [] });

export function createId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function loadWorkspace(): Workspace {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return emptyWorkspace();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyWorkspace();
    const data = parsed as Partial<Workspace>;
    if (data.version !== 1 || !Array.isArray(data.projects) || !Array.isArray(data.handoffs)) {
      return emptyWorkspace();
    }
    return {
      version: 1,
      projects: data.projects.filter(isProject),
      handoffs: data.handoffs.filter(isHandoff),
    };
  } catch {
    return emptyWorkspace();
  }
}

export function saveWorkspace(workspace: Workspace): void {
  localStorage.setItem(WORKSPACE_KEY, JSON.stringify({ ...workspace, version: 1 }));
}

function isProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Project>;
  return typeof item.id === "string" && typeof item.name === "string" &&
    typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

function isHandoff(value: unknown): value is Handoff {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<Handoff>;
  return typeof item.id === "string" && typeof item.projectId === "string" &&
    typeof item.task === "string" && typeof item.progress === "string" &&
    typeof item.nextAction === "string" && typeof item.notes === "string" &&
    Array.isArray(item.links) && item.links.every((link) => typeof link === "string") &&
    Array.isArray(item.files) && typeof item.createdAt === "string" && typeof item.updatedAt === "string";
}

export function handoffsForProject(handoffs: Handoff[], projectId: string): Handoff[] {
  return handoffs
    .filter((handoff) => handoff.projectId === projectId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function latestHandoffForProject(handoffs: Handoff[], projectId: string): Handoff | undefined {
  return handoffsForProject(handoffs, projectId)[0];
}

export type ParsedLinks = { links: string[]; invalid: string[] };

export function parseLinkLines(value: string): ParsedLinks {
  const links: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const raw of value.split(/\n|,/)) {
    const line = raw.trim();
    if (!line) continue;
    let candidate = line;
    if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
    try {
      const url = new URL(candidate);
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) {
        invalid.push(line);
        continue;
      }
      const normalized = url.toString();
      if (!seen.has(normalized)) {
        links.push(normalized);
        seen.add(normalized);
      }
    } catch {
      invalid.push(line);
    }
  }
  return { links, invalid };
}

function openFileDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support local file storage."));
      return;
    }
    const request = indexedDB.open(FILE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(FILE_STORE_NAME)) db.createObjectStore(FILE_STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local file storage."));
  });
}

export async function saveAttachment(file: File, id = createId()): Promise<HandoffFile> {
  const db = await openFileDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FILE_STORE_NAME, "readwrite");
    tx.objectStore(FILE_STORE_NAME).put(file, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save this file."));
    tx.onabort = () => reject(tx.error ?? new Error("File storage was interrupted."));
  });
  db.close();
  return { id, name: file.name, mimeType: file.type || "application/octet-stream", size: file.size };
}

export async function getAttachment(id: string): Promise<Blob | undefined> {
  const db = await openFileDatabase();
  const result = await new Promise<Blob | undefined>((resolve, reject) => {
    const request = db.transaction(FILE_STORE_NAME, "readonly").objectStore(FILE_STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result as Blob | undefined);
    request.onerror = () => reject(request.error ?? new Error("Could not read this file."));
  });
  db.close();
  return result;
}

export async function deleteAttachments(ids: string[]): Promise<void> {
  if (ids.length === 0 || typeof indexedDB === "undefined") return;
  const db = await openFileDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(FILE_STORE_NAME, "readwrite");
    const store = tx.objectStore(FILE_STORE_NAME);
    ids.forEach((id) => store.delete(id));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not remove local files."));
    tx.onabort = () => reject(tx.error ?? new Error("File removal was interrupted."));
  });
  db.close();
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
