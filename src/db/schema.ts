import { pgTable, uuid, varchar, text, timestamp, integer, jsonb } from 'drizzle-orm/pg-core';

export const videos = pgTable('videos', {
  id: uuid('id').primaryKey(),
  userId: varchar('user_id', { length: 255 }).notNull(),
  status: varchar('status', { length: 50 }).notNull().default('uploaded'),
  rawS3Key: text('raw_s3_key').notNull(),
  originalFilename: varchar('original_filename', { length: 500 }),
  fileSizeBytes: integer('file_size_bytes'),
  durationSeconds: integer('duration_seconds'),
  percent: integer('percent').default(0),
  cdnUrls: jsonb('cdn_urls').$type<Record<string, string>>(),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  processedAt: timestamp('processed_at'),
});

export type Video = typeof videos.$inferSelect;
export type NewVideo = typeof videos.$inferInsert;
