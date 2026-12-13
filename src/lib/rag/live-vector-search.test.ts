import assert from "node:assert/strict";
import test from "node:test";
import {
  capChunksPerFile,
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

test("capChunksPerFile limits total and per-file counts", () => {
  const chunks = [
    { content: "a1", fileName: "a.pdf", score: 0.9 },
    { content: "a2", fileName: "a.pdf", score: 0.8 },
    { content: "a3", fileName: "a.pdf", score: 0.7 },
    { content: "b1", fileName: "b.pdf", score: 0.85 },
    { content: "c1", fileName: "c.pdf", score: 0.6 },
  ];
  const capped = capChunksPerFile(chunks, 3, 2);
  assert.equal(capped.length, 3);
  assert.equal(capped.filter((c) => c.fileName === "a.pdf").length, 2);
});
