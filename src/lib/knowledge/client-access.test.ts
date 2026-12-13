import assert from "node:assert/strict";
import test from "node:test";
import { knowledgeAccessWarning, resolveClientFileFilter } from "./client-access";

test("empty selected sources falls back to all public knowledge", async () => {
  const ids = await resolveClientFileFilter(null as never, "team-1", {
    fileAccessMode: "selected_sources",
    allowedBindingIds: [],
  });
  assert.equal(ids, null);
  assert.match(
    knowledgeAccessWarning({ fileAccessMode: "selected_sources", allowedBindingIds: [] }) ?? "",
    /no folders are attached/
  );
});

test("selected files with an empty list stays closed", async () => {
  const ids = await resolveClientFileFilter(null as never, "team-1", {
    fileAccessMode: "selected_files",
    allowedFileIds: [],
  });
  assert.deepEqual(ids, []);
  assert.match(knowledgeAccessWarning({ fileAccessMode: "selected_files" }) ?? "", /no files are chosen/);
});

test("all public has no warning and no file filter", async () => {
  const ids = await resolveClientFileFilter(null as never, "team-1", { fileAccessMode: "all_public" });
  assert.equal(ids, null);
  assert.equal(knowledgeAccessWarning({ fileAccessMode: "all_public" }), null);
});
