-- txs stored back when we fetched with encoding=jsonParsed. put their sigs back in the
-- queue so the worker refetches them as raw json (upserts overwrite nothing important)
update signatures s set status = 'pending', attempts = 0, updated_at = now()
from transactions t
where t.signature = s.signature
  and jsonb_typeof(t.raw->'transaction'->'message'->'accountKeys'->0) = 'object';

-- TODO the worker upsert only touches commitment, so raw stays jsonParsed after a refetch
