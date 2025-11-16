import {
  bigint,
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
  err: jsonb('err'),
  raw: jsonb('raw').notNull(),
  indexedAt: timestamp('indexed_at', { withTimezone: true }).notNull().defaultNow(),
})

export const checkpoints = pgTable('checkpoints', {
  address: text('address').primaryKey(),
  oldestSig: text('oldest_sig'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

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
