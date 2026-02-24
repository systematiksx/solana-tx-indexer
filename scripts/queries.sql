-- random queries I keep retyping. ./scripts/psql.sh < scripts/queries.sql

-- token flows in/out of anything owned by... well, by token account. per mint, per day
select date_trunc('day', s.block_time) as day, t.mint, t.op, count(*), -- numeric power, `10 ^ d` is double precision and you get 3779.586479000001
sum(t.amount / power(10::numeric, t.decimals)) as ui
from token_transfers t join signatures s using (signature)
group by 1, 2, 3 order by 1 desc, 2 limit 50;

-- net SOL change per watched account (fee included)
select b.address, count(*) as txs, sum(b.delta) / 1e9 as sol
from balance_changes b
where b.address in (select address from checkpoints)
group by 1;

-- what's stuck
select status, source, left(last_error, 80) as err, count(*)
from signatures where status <> 'done' group by 1, 2, 3 order by 4 desc;

-- confirmed but not finalized for > 1 min (finalizer behind?)
select signature, slot, updated_at from signatures
where commitment = 'confirmed' and status = 'done' and updated_at < now() - interval '1 minute';

-- biggest fee payers
-- select fee_payer, count(*), sum(fee) / 1e9 from transactions group by 1 order by 3 desc limit 20;
