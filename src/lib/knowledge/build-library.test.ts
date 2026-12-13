import assert from "node:assert/strict";
import test from "node:test";
import { mergeLibraryEntries, type LibraryRow } from "./build-library";
import type { IndexedLookup } from "./library-status";

test("includes team storage files when connectors are empty", () => {
  const merged = mergeLibraryEntries(
    [],
    new Map([["guide.pdf", { lastIndexed: "2025-01-02T00:00:00Z" }]]),
    ["guide.pdf", "draft.docx"]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged.find((f) => f.file_name === "guide.pdf")?.ingest_status, "indexed");
  assert.equal(merged.find((f) => f.file_name === "draft.docx")?.ingest_status, "pending");
});

test("prefers connector rows over storage duplicates", () => {
  const connector: LibraryRow = {
    id: "c1",
    file_name: "readme.md",
    ingest_status: "indexed",
    last_synced_at: "2025-01-01T00:00:00Z",
    last_error: null,
    data_connector_bindings: { path_label: "Drive", provider: "google_drive" },
  };
  const merged = mergeLibraryEntries([connector], new Map(), ["readme.md"]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "c1");
});

test("marks storage files indexed when object_path relative match exists", () => {
  const lookup: IndexedLookup = {
    byName: new Map(),
    byRelativePath: new Map([["wifi.pdf", { lastIndexed: "2025-01-02T00:00:00Z" }]]),
    byObjectPath: new Map(),
  };
  const merged = mergeLibraryEntries([], lookup, ["Wifi.pdf"]);
  assert.equal(merged.find((f) => f.file_name === "Wifi.pdf")?.ingest_status, "indexed");
});

test("storage rows include object_path for reindex", () => {
  const merged = mergeLibraryEntries([], new Map(), ["guides/wifi.pdf"]);
  assert.equal(merged[0]?.object_path, "guides/wifi.pdf");
});