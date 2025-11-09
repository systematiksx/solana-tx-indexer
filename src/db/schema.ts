import {
  bigint,
  integer,
  jsonb,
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
