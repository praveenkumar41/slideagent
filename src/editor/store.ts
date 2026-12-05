"use client";

/**
 * Editor state: the project document, selection, undo/redo history, autosave
 * and live sync with edits made by AI agents.
 *
 * - Every change goes through `change()`, which validates the next document
 *   before accepting it (a bad edit is refused, never saved).
 * - Autosave sends the full document with the revision it was based on; if an
 *   agent wrote in between, the server answers 409, the local version is kept
 *   in History and the agent's version is loaded (nothing is silently lost).
 * - A light poll notices agent edits; they arrive as an undoable step.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeParseProjectDoc, type ProjectDoc } from "@/core/schema";
import { api, ApiError } from "@/lib/api";
import { toast } from "@/components/toast";

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "offline";

const HISTORY_LIMIT = 150;
const SAVE_DEBOUNCE_MS = 600;
const POLL_MS = 1500;

export interface ProjectPayload {
  id: string; doc: ProjectDoc; revision: number; lastWriter: string; recoveredFrom?: number; templateId: string | null; inspirationId: string | null;
}

export function useEditorStore(projectId: string) {
  const [doc, setDoc] = useState<ProjectDoc | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historySize, setHistorySize] = useState({ past: 0, future: 0 });
  const [remoteFlash, setRemoteFlash] = useState(0);

  const docRef = useRef<ProjectDoc | null>(null);
  const revisionRef = useRef(0);
  const past = useRef<ProjectDoc[]>([]);
  const future = useRef<ProjectDoc[]>([]);
  const coalesce = useRef<{ key: string; at: number } | null>(null);
  const dirty = useRef(false);
  const saving = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Timers call the latest save through this ref (save reschedules itself on retry).
  const saveRef = useRef<() => Promise<void>>(async () => {});

  const syncHistory = () => setHistorySize({ past: past.current.length, future: future.current.length });

  const applyDoc = useCallback((next: ProjectDoc) => {
    docRef.current = next;
    setDoc(next);
    setSelectedSlideId((cur) => (cur && next.slides.some((s) => s.id === cur) ? cur : next.slides[0]?.id ?? null));
  }, []);

  // ------------------------------------------------------------ load
  useEffect(() => {
    let alive = true;
    api<{ project: ProjectPayload }>(`/api/projects/${projectId}`)
      .then(({ project }) => {
        if (!alive) return;
        revisionRef.current = project.revision;
        applyDoc(project.doc);
        if (project.recoveredFrom) toast(`This project's saved data was damaged; recovered revision ${project.recoveredFrom}.`, { tone: "error", sticky: true });
      })
      .catch((e) => alive && setLoadError(e.message));
    return () => {
      alive = false;
    };
  }, [projectId, applyDoc]);

  // ------------------------------------------------------------ save
  const save = useCallback(async () => {
    if (saving.current || !dirty.current || !docRef.current) return;
    saving.current = true;
    dirty.current = false;
    setStatus("saving");
    const sent = docRef.current;
    try {
      const r = await api<{ revision: number }>(`/api/projects/${projectId}`, { method: "PUT", json: { doc: sent, baseRevision: revisionRef.current } });
      revisionRef.current = r.revision;
      setStatus(dirty.current ? "dirty" : "saved");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        // Someone else (an agent) saved first. Keep ours in history, adopt theirs.
        await api(`/api/projects/${projectId}/stash`, { method: "POST", json: { doc: docRef.current, reason: "your edits during an agent change" } }).catch(() => {});
        const { project } = await api<{ project: ProjectPayload }>(`/api/projects/${projectId}`);
        past.current.push(docRef.current!);
        revisionRef.current = project.revision;
        dirty.current = false;
        applyDoc(project.doc);
        syncHistory();
        setStatus("saved");
        toast("Claude changed this slideshow while you were editing. Your version is saved in History; Cmd+Z brings it back.", { tone: "info", sticky: true });
      } else if (e instanceof ApiError && e.status === 400) {
        setStatus("error");
        toast(`Couldn't save: ${e.message}`, { tone: "error" });
      } else {
        dirty.current = true;
        setStatus("offline");
        saveTimer.current = setTimeout(() => {
          saveTimer.current = null;
          void saveRef.current();
        }, 3000);
      }
    } finally {
      saving.current = false;
      if (dirty.current && !saveTimer.current) {
        saveTimer.current = setTimeout(() => {
          saveTimer.current = null;
          void saveRef.current();
        }, SAVE_DEBOUNCE_MS);
      }
    }
  }, [projectId, applyDoc]);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const scheduleSave = useCallback(() => {
    dirty.current = true;
    setStatus("dirty");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void save();
    }, SAVE_DEBOUNCE_MS);
  }, [save]);

  // Flush on tab close / navigation.
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) {
        if (docRef.current) navigator.sendBeacon?.(`/api/projects/${projectId}/stash`, new Blob([JSON.stringify({ doc: docRef.current, reason: "unsaved on close" })], { type: "application/json" }));
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [projectId]);

  // ------------------------------------------------------------ change / undo / redo
  const change = useCallback(
    (fn: (d: ProjectDoc) => ProjectDoc, opts: { coalesce?: string } = {}) => {
      const cur = docRef.current;
      if (!cur) return false;
      let next: ProjectDoc;
      try {
        next = fn(cur);
      } catch (e) {
        toast((e as Error).message, { tone: "error" });
        return false;
      }
      if (next === cur) return false;
      const parsed = safeParseProjectDoc(next);
      if (!parsed.ok) {
        toast(`That change isn't valid: ${parsed.error}`, { tone: "error" });
        return false;
      }
      const now = Date.now();
      const sameGroup = opts.coalesce && coalesce.current?.key === opts.coalesce && now - coalesce.current.at < 1200;
      if (!sameGroup) {
        past.current.push(cur);
        if (past.current.length > HISTORY_LIMIT) past.current.shift();
      }
      coalesce.current = opts.coalesce ? { key: opts.coalesce, at: now } : null;
      future.current = [];
      applyDoc(parsed.doc);
      syncHistory();
      scheduleSave();
      return true;
    },
    [applyDoc, scheduleSave],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev || !docRef.current) return;
    future.current.push(docRef.current);
    coalesce.current = null;
    applyDoc(prev);
    syncHistory();
    scheduleSave();
  }, [applyDoc, scheduleSave]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next || !docRef.current) return;
    past.current.push(docRef.current);
    coalesce.current = null;
    applyDoc(next);
    syncHistory();
    scheduleSave();
  }, [applyDoc, scheduleSave]);

  /** Replace the document with a server version (restore, agent change) as one undoable step. */
  const adoptRemote = useCallback(
    (next: ProjectDoc, revision: number) => {
      if (docRef.current) past.current.push(docRef.current);
      future.current = [];
      revisionRef.current = revision;
      applyDoc(next);
      syncHistory();
      setRemoteFlash((n) => n + 1);
    },
    [applyDoc],
  );

  // ------------------------------------------------------------ live sync with agents
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        if (!dirty.current && !saving.current && docRef.current) {
          const r = await api<{ revision: number; lastWriter: string }>(`/api/projects/${projectId}/revision`);
          if (alive && r.revision > revisionRef.current && !dirty.current && !saving.current) {
            const { project } = await api<{ project: ProjectPayload }>(`/api/projects/${projectId}`);
            if (alive && !dirty.current && !saving.current && project.revision > revisionRef.current) adoptRemote(project.doc, project.revision);
          }
        }
      } catch {
        /* next tick */
      }
      if (alive) timer = setTimeout(tick, document.hidden ? POLL_MS * 4 : POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [projectId, adoptRemote]);

  return {
    doc, loadError, status, change, undo, redo, adoptRemote, historySize, remoteFlash,
    selectedSlideId, setSelectedSlideId, selectedId, setSelectedId,
    flush: save,
    revision: () => revisionRef.current,
  };
}

export type EditorStore = ReturnType<typeof useEditorStore>;
