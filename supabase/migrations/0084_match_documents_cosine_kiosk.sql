-- Cosine similarity (0..1 for normalized embeddings) and kiosk filters.
-- Client search ignores reference material and raw source shadows so textbooks
-- cannot outrank an approved how-to.

-- Live databases created this as vector (no typmod). Drop both signatures so
-- CREATE does not leave the inner-product overload in place.
drop function if exists public.match_documents(vector, integer, jsonb);
drop function if exists public.match_documents(vector(768), integer, jsonb);

create or replace function public.match_documents (
  query_embedding vector(768),
  match_count int,
  filter jsonb default '{}'::jsonb
)
returns table (
  id bigint,
  content text,
  metadata jsonb,
  embedding vector(768),
  similarity float
)
language sql stable
as $$
  select
    id,
    content,
    metadata,
    embedding,
    1 - (embedding <=> query_embedding) as similarity
  from documents
  where
    (filter ? 'team_id' and (metadata->>'team_id') = (filter->>'team_id'))
    and (
      not (filter ? 'visibility_scope')
      or (
        (filter->>'visibility_scope') = 'team'
        and coalesce(metadata->>'visibility_scope', 'internal') in ('internal', 'public')
      )
      or (
        (filter->>'visibility_scope') = 'client'
        and (
          coalesce(metadata->>'visibility_scope', 'internal') = 'public'
          or (
            coalesce(metadata->>'visibility_scope', 'internal') = 'restricted'
            and (
              filter ? 'allowed_client_codes'
              and metadata->'allowed_client_codes' ?| (
                select array_agg(value::text)
                from jsonb_array_elements_text(filter->'allowed_client_codes')
              )
            )
          )
        )
        and coalesce(metadata->>'doc_intent', '') <> 'reference'
        and coalesce(metadata->>'index_role', '') <> 'source_shadow'
      )
      or (
        (filter->>'visibility_scope') not in ('team', 'client')
        and (
          coalesce(metadata->>'visibility_scope', 'internal') = (filter->>'visibility_scope')
          or (metadata->>'visibility_scope') is null
        )
      )
    )
    and (
      not (filter ? 'allowed_file_ids')
      or (
        filter->'allowed_file_ids' = '[]'::jsonb
        or (metadata->>'file_id') in (
          select value::text
          from jsonb_array_elements_text(filter->'allowed_file_ids')
        )
      )
    )
    and (
      not (filter ? 'file_id')
      or (metadata->>'file_id') = (filter->>'file_id')
    )
    and (
      jsonb_strip_nulls(filter - 'team_id' - 'visibility_scope' - 'allowed_client_codes' - 'allowed_file_ids' - 'file_id' - 'context' - 'language' - 'file_access_mode') = '{}'::jsonb
      or metadata @> (filter - 'team_id' - 'visibility_scope' - 'allowed_client_codes' - 'allowed_file_ids' - 'file_id' - 'context' - 'language' - 'file_access_mode')
    )
  order by embedding <=> query_embedding
  limit match_count;
$$;

grant execute on function public.match_documents(vector(768), int, jsonb) to anon, authenticated, service_role;

comment on function public.match_documents(vector(768), int, jsonb) is
'Semantic search. similarity is cosine similarity (1 - cosine distance). Client scope hides doc_intent=reference and index_role=source_shadow.';

create index if not exists idx_documents_metadata_doc_intent
  on public.documents using btree ((metadata->>'doc_intent'));

create index if not exists idx_documents_metadata_index_role
  on public.documents using btree ((metadata->>'index_role'));
