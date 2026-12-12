import assert from "node:assert/strict";
import test from "node:test";
import { extractGeneratedDocument, extractMarkdownTitle } from "./extract-generated-document";

test("reads markdown from common n8n response shapes", () => {
  assert.equal(extractGeneratedDocument({ document: "# Direct" }), "# Direct");
  assert.equal(extractGeneratedDocument([{ json: { content: "# Wrapped" } }]), "# Wrapped");
  assert.equal(extractGeneratedDocument({ data: { output: "# Nested" } }), "# Nested");
  assert.equal(extractGeneratedDocument(null), "");
});

test("uses the first markdown heading as the title", () => {
  assert.equal(extractMarkdownTitle("intro\n# Reset password\n1. Step"), "Reset password");
  assert.equal(extractMarkdownTitle("Plain first line"), "Plain first line");
});
