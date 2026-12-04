// Story 7.5a (X-13): the request-key persistence (resources/js/lib/concept-upload-key.ts). @unit. Run: npm run test:unit
import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { conceptUploadKey } from "../../resources/js/lib/concept-upload-key.ts";

function memory() {
    const m = new Map<string, string>();
    return {
        m,
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, v),
        removeItem: (k: string) => void m.delete(k),
    };
}

function form(bytes: string, notes = "n") {
    const data = new FormData();
    data.set("file", new File([bytes], "a.png", { type: "image/png" }));
    data.set("notes", notes);
    return data;
}

const UUID_V4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("conceptUploadKey", () => {
    test("the same logical upload re-sends the same UUID v4 until it is retired", async () => {
        const store = memory();
        const a = form("bytes");
        await conceptUploadKey("p1", a, store);
        const first = a.get("requestKey") as string;
        assert.match(first, UUID_V4);
        const b = form("bytes");
        const retire = await conceptUploadKey("p1", b, store);
        assert.equal(b.get("requestKey"), first);
        retire();
        assert.equal(store.m.size, 0);
        const c = form("bytes");
        await conceptUploadKey("p1", c, store);
        assert.notEqual(c.get("requestKey"), first);
    });

    test("different bytes, notes or project get a different key", async () => {
        const store = memory();
        const keys = new Set<string>();
        for (const [project, bytes, notes] of [
            ["p1", "x", "n"],
            ["p1", "y", "n"],
            ["p1", "x", "m"],
            ["p2", "x", "n"],
        ] as const) {
            const data = form(bytes, notes);
            await conceptUploadKey(project, data, store);
            keys.add(data.get("requestKey") as string);
        }
        assert.equal(keys.size, 4);
        assert.ok(
            [...store.m.keys()].every((k) =>
                k.startsWith('concept-upload:["p'),
            ),
        );
    });
});
