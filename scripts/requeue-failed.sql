-- put failed sigs back in the queue
update signatures set status = 'pending', attempts = 0, updated_at = now()
where status = 'failed';

-- only the ones that died on 429s
-- update signatures set status = 'pending', attempts = 0
-- where status = 'failed' and last_error like '%http 429%';
