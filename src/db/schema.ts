import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

export const transactions = pgTable('transactions', {
  signature: text('signature').primaryKey(),
  slot: bigint('slot', { mode: 'number' }).notNull(),
  blockTime: timestamp('block_time', { withTimezone: true }),
  fee: integer('fee').notNull(),
  feePayer: text('fee_payer'),
  computeUnits: integer('compute_units'),
  version: text('version'),
  err: jsonb('err'),
  commitment: text('commitment').notNull().default('finalized'),
  raw: jsonb('raw').notNull(),
  indexedAt: timestamp('indexed_at', { withTimezone: true }).notNull().defaultNow(),
})

export const checkpoints = pgTable('checkpoints', {
  address: text('address').primaryKey(),
  // backfill walks backwards from here (getSignaturesForAddress `before`)
  oldestSig: text('oldest_sig'),
  oldestSlot: bigint('oldest_slot', { mode: 'number' }),
  // head catch-up after a restart goes down to here (`until`)
  newestSig: text('newest_sig'),
  newestSlot: bigint('newest_slot', { mode: 'number' }),
  backfillDone: boolean('backfill_done').notNull().default(false),
  // how many sigs backfill has enqueued so far, so BACKFILL_LIMIT holds across restarts
  backfilled: integer('backfilled').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// the work queue. a sig is 'pending' until its tx is fetched + parsed + written
export const signatures = pgTable(
  'signatures',
  {
    signature: text('signature').primaryKey(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
    blockTime: timestamp('block_time', { withTimezone: true }),
    failed: boolean('failed').notNull().default(false),
    source: text('source').notNull(), // backfill | live
    commitment: text('commitment').notNull().default('finalized'), // confirmed | finalized
    status: text('status').notNull().default('pending'), // pending | done | failed | skipped
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // matches the worker's "pending, live first, newest first" query
  (t) => [index('signatures_queue_idx').on(t.status, t.source, t.slot)],
)

export const accountSignatures = pgTable(
  'account_signatures',
  {
    address: text('address').notNull(),
    signature: text('signature').notNull(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.address, t.signature] }),
    // "latest N txs for this account"
    index('account_signatures_slot_idx').on(t.address, t.slot.desc()),
  ],
)

export const systemTransfers = pgTable(
  'system_transfers',
  {
    signature: text('signature').notNull(),
    ix: text('ix').notNull(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
    op: text('op').notNull(),
    source: text('source').notNull(),
    destination: text('destination').notNull(),
    lamports: bigint('lamports', { mode: 'bigint' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.signature, t.ix] })],
)

export const tokenTransfers = pgTable(
  'token_transfers',
  {
    signature: text('signature').notNull(),
    ix: text('ix').notNull(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
    op: text('op').notNull(),
    mint: text('mint'),
    source: text('source'),
    destination: text('destination'),
    authority: text('authority'),
    // u64 does not fit in a pg bigint
    amount: numeric('amount', { precision: 20, scale: 0 }).notNull(),
    decimals: integer('decimals'),
  },
  (t) => [primaryKey({ columns: [t.signature, t.ix] })],
)

export const balanceChanges = pgTable(
  'balance_changes',
  {
    signature: text('signature').notNull(),
    address: text('address').notNull(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
    pre: bigint('pre', { mode: 'bigint' }).notNull(),
    post: bigint('post', { mode: 'bigint' }).notNull(),
    delta: bigint('delta', { mode: 'bigint' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.signature, t.address] })],
)

export const stakeOps = pgTable(
  'stake_ops',
  {
    signature: text('signature').notNull(),
    ix: text('ix').notNull(),
    slot: bigint('slot', { mode: 'number' }).notNull(),
    op: text('op').notNull(),
    stakeAccount: text('stake_account').notNull(),
    voteAccount: text('vote_account'),
    authority: text('authority'),
    destination: text('destination'),
    lamports: bigint('lamports', { mode: 'bigint' }),
  },
  (t) => [primaryKey({ columns: [t.signature, t.ix] })],
)
