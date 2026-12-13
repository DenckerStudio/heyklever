import assert from "node:assert/strict";
import test from "node:test";
import {
  isClientVisible,
  keywordScore,
  keywordTerms,
  matchesAllowedFile,
} from "./live-vector-search";

test("keywordTerms keeps Norwegian words and drops short tokens", () => {
  assert.deepEqual(keywordTerms("aktivere bruker SMS"), ["aktivere", "bruker", "SMS"]);
  assert.deepEqual(keywordTerms("hi"), []);
});

test("keywordScore ranks overlapping terms", () => {
  const content = "Aktivere nylig opprettet bruker - får ikke engangspassord på SMS";
  assert.equal(keywordScore(content, ["aktivere", "SMS"]), 1);
  assert.ok(keywordScore(content, ["aktivere", "outlook"]) < 1);
});

test("matchesAllowedFile accepts object_path, file name, and basename", () => {
  const payload = {
    file_id: "teams/abc/Aktivere_opprettet_frid_bruker.pdf",
    object_path: "teams/abc/Aktivere_opprettet_frid_bruker.pdf",
    file_name: "Aktivere_opprettet_frid_bruker.pdf",
  };
  assert.equal(matchesAllowedFile(payload, null), true);
  assert.equal(matchesAllowedFile(payload, []), false);
  assert.equal(matchesAllowedFile(payload, ["Aktivere_opprettet_frid_bruker.pdf"]), true);
  assert.equal(matchesAllowedFile(payload, ["teams/abc/Aktivere_opprettet_frid_bruker.pdf"]), true);
  assert.equal(matchesAllowedFile(payload, ["missing.pdf"]), false);
});

test("isClientVisible keeps public and restricted only", () => {
  assert.equal(isClientVisible({ visibility_scope: "public" }), true);
  assert.equal(isClientVisible({ visibility_scope: "restricted" }), true);
  assert.equal(isClientVisible({ visibility_scope: "internal" }), false);
  assert.equal(isClientVisible({}), false);
});
