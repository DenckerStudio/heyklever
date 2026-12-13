import assert from "node:assert/strict";
import test from "node:test";
import { fileIncludesKnowledgeId, notebookKnowledgeFileId } from "./notebook-file-id";

test("notebookKnowledgeFileId prefers storage id", () => {
  const id = notebookKnowledgeFileId({
    id: "obj-1",
    name: "readme.md",
    type: "file",
    path: "docs/readme.md",
  });
  assert.equal(id, "obj-1");
});

test("fileIncludesKnowledgeId matches id or name", () => {
  const file = { id: "obj-1", name: "readme.md", type: "file" as const };
  assert.equal(fileIncludesKnowledgeId(["obj-1"], file), true);
  assert.equal(fileIncludesKnowledgeId(["readme.md"], file), true);
  assert.equal(fileIncludesKnowledgeId(["other"], file), false);
});