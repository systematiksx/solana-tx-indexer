import { bigint, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'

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
