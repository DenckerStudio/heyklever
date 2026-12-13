# Document to Markdown (upload)

Library **Upload** (`POST /api/knowledge/normalize-markdown`) sends one file to n8n. The workflow rewrites it as GitHub-flavored Markdown **without adding facts**. The app then stores `{stem}.md` and indexes it through the File Ingest Pipeline.

Set `N8N_DOCUMENT_TO_MARKDOWN_WEBHOOK_URL` to the production webhook. Do not reuse generate/train webhooks — those are allowed to invent content.

If extraction is empty or too short, the UI asks the **team** to fill the gaps. Klever does not generate missing steps.

## Request

`multipart/form-data`:

| Field | Value |
| --- | --- |
| `teamId` | Team UUID |
| `fileName` | Original file name |
| `language` | `en` or `no` |
| `mode` | `normalize` |
| `file` | Binary (pdf, doc, docx, txt, md) |

## Model instructions

Use these instructions on the LLM node. They stay in the workflow, not in the app.

- Preserve every procedure, warning, product name, and number from the source.
- Do not invent steps, prerequisites, or troubleshooting that the source does not state.
- Output GitHub-flavored Markdown only: one H1 title, then H2/H3 sections, lists, and tables when the source is tabular.
- Write in the requested `language`.
- If the file has no extractable text, return an error instead of a guessed document.

## Response

```json
{ "document": "# Title\n\n## Section\n\n1. Step from the source.\n", "issues": [] }
```