import { Head, router } from "@inertiajs/react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { Button } from "@/Components/ui/Button";
import { Panel } from "@/Components/ui/Card";
import { ConceptGallery } from "@/Components/ui/ConceptCard";
import { Field } from "@/Components/ui/Field";
import { InlineAlert } from "@/Components/ui/InlineAlert";
import { Textarea } from "@/Components/ui/Textarea";
import {
    UploadDropzone,
    type UploadStatus,
} from "@/Components/ui/UploadDropzone";
import { AdminShell } from "@/Layouts/AdminShell";
import { logoutAndVerifySession } from "@/lib/auth";
import { conceptUploadKey } from "@/lib/concept-upload-key";
import {
    adminConceptLabel,
    apiError,
    cardStatus,
    signed,
    uploadedNotice,
} from "@/lib/concepts";

/**
 * Story 7.5a (D-05, FR39; UX §14 admin "Concepts"): Next's concepts manager (`admin/projects/[id]/concepts/page.tsx`).
 * On load it fetches every concept and POSTs the concepts read-state (as Next). The one primary action is "Upload concept":
 * the file and notes go to POST /api/admin/projects/{id}/concepts with the sessionStorage request key (X-13), so a retry
 * after a lost answer replays; only a confirmed success retires the key. Replace, revision, publish and delete are 7.5b-7.6.
 */
type AdminConcept = {
    id: string;
    number: number;
    status: string;
    notes: string | null;
    revisionVersion: number;
    imageUrl: string | null;
    imageKey?: string;
    unresolvedFeedbackCount: number;
};
type Props = {
    projectId: string;
    title: string;
    user: { name: string; email: string };
};

/** XHR rather than fetch: the dropzone shows real upload progress. Resolves with the status and parsed body (or null). */
function send(
    url: string,
    data: FormData,
    onProgress: (loaded: number, total: number) => void,
): Promise<{ ok: boolean; body: unknown }> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url);
        xhr.setRequestHeader("Accept", "application/json");
        xhr.withCredentials = true;
        xhr.upload.onprogress = (e) => onProgress(e.loaded, e.total);
        xhr.onload = () => {
            let body: unknown = null;
            try {
                body = JSON.parse(xhr.responseText);
            } catch {
                body = null;
            }
            resolve({ ok: xhr.status >= 200 && xhr.status < 300, body });
        };
        xhr.onerror = () => reject(new Error("network"));
        xhr.send(data);
    });
}

export default function AdminConcepts({ projectId, title, user }: Props) {
    const base = `/admin/projects/${projectId}`;
    const api = `/api/admin/projects/${projectId}/concepts`;
    const [concepts, setConcepts] = useState<AdminConcept[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [file, setFile] = useState<File | null>(null);
    const [notes, setNotes] = useState("");
    const [status, setStatus] = useState<UploadStatus>({ phase: "idle" });
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const busy = status.phase === "uploading";

    const refresh = useCallback(async () => {
        try {
            const res = await fetch(api, {
                cache: "no-store",
                headers: { Accept: "application/json" },
                credentials: "same-origin",
            });
            const body = (await res.json().catch(() => null)) as {
                concepts?: AdminConcept[];
            } | null;
            if (!res.ok)
                throw new Error(apiError(body, "Failed to load concepts"));
            setConcepts(body?.concepts ?? []);
            setLoadError(null);
        } catch (e) {
            setLoadError(
                e instanceof Error && e.message !== "Failed to fetch"
                    ? e.message
                    : "Failed to load concepts",
            );
        } finally {
            setLoading(false);
        }
    }, [api]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from an external system; state is set after the await
        void refresh();
        void fetch(`/api/projects/${projectId}/read-state`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            credentials: "same-origin",
            body: JSON.stringify({ area: "concepts" }),
        }).catch(() => undefined);
    }, [projectId, refresh]);

    async function upload(e: FormEvent) {
        e.preventDefault();
        if (!file || busy) return;
        setError(null);
        setSuccess(null);
        const data = new FormData();
        data.set("file", file);
        data.set("notes", notes);
        const retire = await conceptUploadKey(projectId, data);
        setStatus({
            phase: "uploading",
            fileName: file.name,
            loaded: 0,
            total: file.size,
        });
        try {
            const { ok, body } = await send(api, data, (loaded, total) =>
                setStatus({
                    phase: "uploading",
                    fileName: file.name,
                    loaded,
                    total,
                }),
            );
            if (!ok) {
                setStatus({ phase: "idle" });
                setError(apiError(body, "Upload failed"));
                return;
            }
            retire();
            setStatus({ phase: "done", fileName: file.name });
            setSuccess(uploadedNotice(body));
            setFile(null);
            setNotes("");
            await refresh();
        } catch {
            // The answer was lost: the upload may have committed. The key stays, so retrying replays it (X-13).
            setStatus({ phase: "idle" });
            setError(
                "Upload failed. We could not confirm the upload; try again and it will not be published twice.",
            );
        }
    }

    const userMenu = {
        user,
        accountHref: "/account",
        onSignOut: () =>
            void logoutAndVerifySession()
                .then(() => router.visit("/login"))
                .catch(() => undefined),
    };

    return (
        <AdminShell
            area="queue"
            areaHrefs={{ queue: "/admin", health: "/admin/health" }}
            userMenu={userMenu}
            project={{
                name: title,
                current: "concepts",
                hrefs: {
                    overview: base,
                    concepts: `${base}/concepts`,
                    brief: `${base}/brief`,
                },
            }}
        >
            <Head title={`${title}: Concepts`} />
            <h1 className="text-2xl font-semibold text-fg">Concepts manager</h1>

            <Panel title="Upload and publish concept">
                <form
                    className="flex flex-col gap-4"
                    onSubmit={(e) => void upload(e)}
                    aria-label="Upload concept"
                >
                    <p className="text-base text-fg-2">
                        Uploads get the next concept number and are published to
                        the client at once.
                    </p>
                    <UploadDropzone
                        kind="conceptImage"
                        label="Concept image"
                        status={status}
                        onFile={(f) => {
                            setFile(f);
                            setStatus({ phase: "idle" });
                        }}
                    />
                    {file && !busy ? (
                        <p className="text-base text-fg" data-selected-file>
                            Selected: {file.name}
                        </p>
                    ) : null}
                    <Field
                        label="Notes"
                        hint="Shown to the client with the concept."
                    >
                        <Textarea
                            rows={3}
                            value={notes}
                            readOnly={busy}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                    </Field>
                    {error ? (
                        <InlineAlert tone="danger" announce>
                            {error}
                        </InlineAlert>
                    ) : null}
                    {success ? (
                        <InlineAlert tone="success" announce>
                            {success}
                        </InlineAlert>
                    ) : null}
                    <div>
                        <Button
                            type="submit"
                            variant="primary"
                            loading={busy}
                            loadingLabel="Uploading…"
                            disabledReason={
                                file ? null : "Choose an image first."
                            }
                        >
                            Upload concept
                        </Button>
                    </div>
                </form>
            </Panel>

            <Panel title={`Concepts (${concepts.length})`}>
                <ConceptGallery
                    label="Concepts"
                    loading={loading}
                    error={loadError}
                    onRetry={() => void refresh()}
                    concepts={concepts.map((c) => ({
                        id: c.id,
                        number: c.number,
                        version: c.revisionVersion,
                        image: signed(c.imageUrl, c.imageKey),
                        href: `/project/${projectId}/concept/${c.id}?from=admin`,
                        status: cardStatus(c.status),
                        note: (
                            <span
                                data-concept-number={c.number}
                                data-concept-version={c.revisionVersion}
                                data-concept-status={c.status}
                            >
                                {adminConceptLabel(
                                    c.status,
                                    c.unresolvedFeedbackCount,
                                )}
                            </span>
                        ),
                    }))}
                    empty={
                        <p className="text-base text-fg-2">
                            No concepts yet. Upload the first one above.
                        </p>
                    }
                />
            </Panel>
        </AdminShell>
    );
}
