import assert from "node:assert/strict";
import test from "node:test";
import {
  buildEmbeddingText,
  classifyIngest,
  coerceArticleMarkdown,
  parseArticleMarkdown,
  splitArticleSections,
} from "./article-schema.ts";
import { KIOSK_MIN_COSINE } from "../rag/kiosk-score.ts";

const ARTICLE = `---
title: Wi-Fi for gjester
intent: how_to
audience: kiosk
systems: [wifi]
aliases:
  - gjestenett
language: no
visibility: public
---

# Wi-Fi for gjester

## Gjelder
Gjestenett.

## Svar
1. Velg Viken-Gjest.
2. Registrer enheten.

## Ikke dette
- Ansatt-Wi-Fi

## Kilder
KBI 000980
`;

test("parses a canonical how-to", () => {
  const parsed = parseArticleMarkdown(ARTICLE);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.article?.frontmatter.title, "Wi-Fi for gjester");
  assert.equal(parsed.article?.frontmatter.aliases[0], "gjestenett");
  assert.match(parsed.article?.sections.svar ?? "", /Viken-Gjest/);
  assert.match(parsed.article?.sections.svar ?? "", /Registrer enheten/);
});

test("holds raw uploads out of the kiosk and accepts a finished article", () => {
  const raw = classifyIngest({
    objectPath: "teams/team/Wifi_for_gjester.pdf",
    fileName: "Wifi_for_gjester.pdf",
    content: "",
  });
  assert.equal(raw.visibilityScope, "internal");
  assert.equal(raw.needsNormalization, true);

  const textbook = classifyIngest({
    objectPath: "teams/team/02_Datakommunikasjon_og_maskinvare.pdf",
    fileName: "02_Datakommunikasjon_og_maskinvare.pdf",
    pageCount: 80,
  });
  assert.equal(textbook.docIntent, "reference");
  assert.equal(textbook.needsNormalization, false);
  assert.equal(textbook.visibilityScope, "internal");

  const ready = classifyIngest({
    objectPath: "teams/team/knowledge/wi-fi-for-gjester.md",
    fileName: "wi-fi-for-gjester.md",
    content: ARTICLE,
  });
  assert.equal(ready.canonical, true);
  assert.equal(ready.visibilityScope, "public");
});

test("embedding text includes title and aliases, and sections stay short", () => {
  const text = buildEmbeddingText("Wi-Fi", ["gjestenett"], "Velg nettverket.");
  assert.match(text, /gjestenett/);
  const chunks = splitArticleSections(ARTICLE, 500);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((chunk) => chunk.length <= 500));
});

test("repairs an Ollama article that opens with a yaml label instead of frontmatter fences", () => {
  const raw = `yaml
title: Hvordan tilkoble deg til gjestewifinet
intent: how_to
audience: kiosk
systems: 
- wifi
aliases: 
  - Gjest
language: no
visibility: public
\`\`\`

# Hvordan tilkoble deg til gjestewifinet

## Gjelder
Gjesten skal på wifi.

## Svar
1. Glem det gamle nettet.
2. Velg Gjest.

## Ikke dette
- Ikke hjemmenettet.

## Kilder
wifi.md`;
  const parsed = parseArticleMarkdown(coerceArticleMarkdown(raw));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.article?.frontmatter.title, "Hvordan tilkoble deg til gjestewifinet");
  assert.match(parsed.article?.sections.svar ?? "", /Velg Gjest/);
  assert.match(parsed.article?.sections.svar ?? "", /Glem det gamle nettet/);
});

test("kiosk score gate is cosine similarity, not the old inner-product cutoff", () => {
  assert.ok(KIOSK_MIN_COSINE > 0.4 && KIOSK_MIN_COSINE < 0.7);
});
