-- Allow prepared Markdown drafts in generated_outputs.

alter table public.generated_outputs
  drop constraint if exists generated_outputs_output_type_check;

alter table public.generated_outputs
  add constraint generated_outputs_output_type_check
  check (output_type in (
    'user-manual',
    'documentation',
    'step-by-step',
    'blog-post',
    'custom',
    'markdown-normalize'
  ));
