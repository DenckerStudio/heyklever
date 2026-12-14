import assert from "node:assert/strict";
import test from "node:test";
import { friendlyDocumentTitle, sanitizeChunkForModel } from "./chunk-sanitize";

test("sanitizeChunkForModel drops TOPdesk metadata lines", () => {
  const raw = `KBI 000019 - Programmer og nettsteder
Endret 8. november 2024 kl. 16:00 CET av Victoria Kostova
Koble til gjestenett: velg Wi-Fi og logg inn med kode fra resepsjon.`;
  const cleaned = sanitizeChunkForModel(raw);
  assert.ok(!cleaned.includes("Victoria"));
  assert.ok(!cleaned.includes("KBI 000019"));
  assert.ok(cleaned.includes("gjestenett"));
});

test("friendlyDocumentTitle shortens pdf file names", () => {
  assert.equal(friendlyDocumentTitle("Wifi_for_gjester_frid.pdf"), "Wifi for gjester");
});