import assert from "node:assert/strict";
import test from "node:test";
import {
  detectUploadQualityIssues,
  findIndexedMatch,
  indexedLookupFromDocumentRows,
  libraryNeedsReindex,
  markdownLibraryName,
  normalizeLibraryKey,
  relativePathFromObjectPath,
  type IndexedLookup,
} from "./library-status";

test("matches indexed docs by relative path ignoring case", () => {
  const lookup: IndexedLookup = {
    byName: new Map([["wifi.pdf", { lastIndexed: "2025-01-01T00:00:00Z" }]]),
    byRelativePath: new Map([["wifi.pdf", { lastIndexed: "2025-01-01T00:00:00Z" }]]),
    byObjectPath: new Map(),
  };
  const hit = findIndexedMatch(lookup, "Wifi.pdf");
  assert.equal(hit?.lastIndexed, "2025-01-01T00:00:00Z");
});

test("strips teams/{id}/ from object paths", () => {
  assert.equal(
    relativePathFromObjectPath("teams/abc/Folder/file.pdf", "abc"),
    "Folder/file.pdf"
  );
});

test("indexedLookupFromDocumentRows uses langchain metadata without created_at", () => {
  const teamId = "a1dacebc-f716-46c2-bc01-8c1f9d68c148";
  const lookup = indexedLookupFromDocumentRows(
    [
      {
        metadata: {
          file_name: "Aktivere_opprettet_frid_bruker.pdf",
          object_path: `teams/${teamId}/Aktivere_opprettet_frid_bruker.pdf`,
          team_id: teamId,
        },
      },
    ],
    teamId
  );
  const hit = findIndexedMatch(lookup, "Aktivere_opprettet_frid_bruker.pdf");
  assert.equal(hit?.objectPath, `teams/${teamId}/Aktivere_opprettet_frid_bruker.pdf`);
});

test("libraryNeedsReindex covers pending and error", () => {
  assert.equal(libraryNeedsReindex("pending"), true);
  assert.equal(libraryNeedsReindex("error"), true);
  assert.equal(libraryNeedsReindex("indexed"), false);
  assert.equal(libraryNeedsReindex("updated"), false);
});

test("markdownLibraryName swaps the extension", () => {
  assert.equal(markdownLibraryName("Wifi for gjester.pdf"), "Wifi for gjester.md");
  assert.equal(normalizeLibraryKey("A.PDF"), "a.pdf");
});

test("detectUploadQualityIssues flags empty-looking markdown", () => {
  const issues = detectUploadQualityIssues("Wifi_for_gjester.pdf");
  assert.ok(issues.length > 0);
  const ok = detectUploadQualityIssues(
    "# Guest WiFi\n\n1. Connect to Viken-Gjest and open a browser.\n2. Enter the guest name and a phone number for SMS.\n3. The sponsor confirms the request in ClearPass."
  );
  assert.deepEqual(ok, []);
});