// Story 7.5a (X-13): the port of Next's lib/concept-upload-key.ts. The logical request's identity (project, mode,
// target, notes and a SHA-256 of the bytes) maps to one UUID v4 kept in sessionStorage, so a retry after a lost response,
// a reload or a navigation re-sends the same requestKey and the server replays its receipt. Only an explicit success
// retires the key; changed content or action gets a different identity. No imports, so tests/js runs it.

type KeyStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export async function conceptUploadIdentity(
    projectId: string,
    data: FormData,
): Promise<string> {
    const file = data.get("file") as File;
    const digest = await crypto.subtle.digest(
        "SHA-256",
        await file.arrayBuffer(),
    );
    const hash = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
    ).join("");
    return `concept-upload:${JSON.stringify([projectId, data.get("uploadMode") ?? "concept", data.get("conceptId"), data.get("conceptNumber"), data.get("notes"), data.get("assetNotes"), hash])}`;
}

/** Sets `requestKey` on the form data; returns the retire function to call after a confirmed success. */
export async function conceptUploadKey(
    projectId: string,
    data: FormData,
    store: KeyStore = sessionStorage,
): Promise<() => void> {
    const storageKey = await conceptUploadIdentity(projectId, data);
    const key = store.getItem(storageKey) ?? crypto.randomUUID();
    store.setItem(storageKey, key);
    data.set("requestKey", key);
    return () => store.removeItem(storageKey);
}
