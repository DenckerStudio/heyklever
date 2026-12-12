import assert from "node:assert/strict";
import test from "node:test";
import { destinationForLegacyKey } from "./legacy-layout";

test("flattens public, private, and member paths onto the team root", () => {
  const base = "teams/team-1";
  assert.deepEqual(destinationForLegacyKey(base, "teams/team-1/Public/AI-Docs/guide.md"), {
    dest: "teams/team-1/AI-Docs/guide.md",
    visibility: "public",
  });
  assert.deepEqual(destinationForLegacyKey(base, "teams/team-1/Private/notes.txt"), {
    dest: "teams/team-1/notes.txt",
    visibility: "internal",
  });
  assert.deepEqual(destinationForLegacyKey(base, "teams/team-1/Members/user-1/photo.png"), {
    dest: "teams/team-1/photo.png",
    visibility: "internal",
  });
  assert.equal(destinationForLegacyKey(base, "teams/team-1/AI-Docs/guide.md"), null);
  assert.equal(destinationForLegacyKey(base, "teams/team-1/Public"), null);
});
