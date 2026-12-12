# Document to Markdown (normalize)

HeyKlever **Prepare** (`POST /api/knowledge/normalize-markdown`) sends one uploaded file to n8n. The workflow rewrites the document as GitHub-flavored Markdown without adding facts.

Set `N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL` to the production webhook. Do not reuse `N8N_TRAIN_AI_GENERATE_WEBHOOK_URL`. That webhook expects a questionnaire and is allowed to draft new content.

## Request

`multipart/form-data`:

| Field | Value |
| --- | --- |
| `teamId` | Team UUID |
| `userId` | Authenticated user UUID |
| `fileName` | Original file name |
| `language` | `en` or `no` |
| `mode` | `normalize` |
| `runbookMode` | `true` or `false` |
| `file` | Binary (pdf, doc, docx, txt, md) |

## Model instructions

Use these instructions on the LLM node. They stay in the workflow, not in the app.

- Preserve every procedure, warning, product name, and number from the source.
- Do not invent steps, prerequisites, or troubleshooting that the source does not state.
- Output GitHub-flavored Markdown only: one H1 title, then H2/H3 sections, lists, and tables when the source is tabular.
- When `runbookMode` is `true`, prefer a Prerequisites section and numbered steps. Still omit anything the source does not say.
- Write in the requested `language`.
- If the file has no extractable text, return an error instead of a guessed document.

## Response

JSON the app can read as `document` (also accepted: `content`, `output`, or an n8n item `{ json: { document } }`):

```json
{ "document": "# Title\n\n## Section\n\n1. Step from the source.\n" }
```

Apply migration `0084_markdown_normalize_output_type.sql` before drafts can be stored as `output_type = markdown-normalize`.
