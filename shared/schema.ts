import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, timestamp, uniqueIndex, index, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const userReviews = pgTable("user_reviews", {
  id: serial("id").primaryKey(),
  mediaType: varchar("media_type", { length: 10 }).notNull(),
  mediaId: integer("media_id").notNull(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  displayName: varchar("display_name", { length: 100 }).notNull(),
  rating: integer("rating"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("idx_reviews_media").on(table.mediaType, table.mediaId),
  index("idx_reviews_device").on(table.deviceId),
  uniqueIndex("idx_reviews_unique").on(table.mediaType, table.mediaId, table.deviceId),
]);

export const tasteProfiles = pgTable("taste_profiles", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 8 }).notNull().unique(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  displayName: varchar("display_name", { length: 100 }).notNull(),
  ratings: text("ratings").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_taste_device").on(table.deviceId),
  index("idx_taste_code").on(table.code),
]);

export const referralCampaigns = pgTable("referral_campaigns", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  prizeDescription: text("prize_description").notNull(),
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  winnerDeviceId: varchar("winner_device_id", { length: 100 }),
  winnerName: varchar("winner_name", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_campaigns_status").on(table.status),
]);

export const referrals = pgTable("referrals", {
  id: serial("id").primaryKey(),
  campaignId: integer("campaign_id").notNull(),
  referrerDeviceId: varchar("referrer_device_id", { length: 100 }).notNull(),
  referrerName: varchar("referrer_name", { length: 100 }),
  refereeDeviceId: varchar("referee_device_id", { length: 100 }).notNull(),
  refereeName: varchar("referee_name", { length: 100 }),
  referralCode: varchar("referral_code", { length: 20 }).notNull(),
  verified: boolean("verified").default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_referrals_campaign").on(table.campaignId),
  index("idx_referrals_referrer").on(table.referrerDeviceId),
  uniqueIndex("idx_referrals_code_unique").on(table.campaignId, table.referralCode),
  uniqueIndex("idx_referrals_unique").on(table.campaignId, table.refereeDeviceId),
]);

export const syncProfiles = pgTable("sync_profiles", {
  id: serial("id").primaryKey(),
  syncCode: varchar("sync_code", { length: 10 }).notNull().unique(),
  data: text("data").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_sync_code").on(table.syncCode),
]);

export const syncDevices = pgTable("sync_devices", {
  id: serial("id").primaryKey(),
  syncCode: varchar("sync_code", { length: 10 }).notNull(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  deviceName: varchar("device_name", { length: 100 }),
  linkedAt: timestamp("linked_at").defaultNow(),
}, (table) => [
  index("idx_sync_devices_code").on(table.syncCode),
  uniqueIndex("idx_sync_devices_unique").on(table.syncCode, table.deviceId),
]);

export const friendInvites = pgTable("friend_invites", {
  code: varchar("code", { length: 12 }).primaryKey(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  displayName: varchar("display_name", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_friend_invites_device").on(table.deviceId),
]);

export const friendships = pgTable("friendships", {
  id: serial("id").primaryKey(),
  requesterDeviceId: varchar("requester_device_id", { length: 100 }).notNull(),
  requesterName: varchar("requester_name", { length: 100 }),
  recipientDeviceId: varchar("recipient_device_id", { length: 100 }).notNull(),
  recipientName: varchar("recipient_name", { length: 100 }),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  uniqueIndex("idx_friendships_pair").on(table.requesterDeviceId, table.recipientDeviceId),
  index("idx_friendships_requester").on(table.requesterDeviceId),
  index("idx_friendships_recipient").on(table.recipientDeviceId),
]);

export const friendActivity = pgTable("friend_activity", {
  id: serial("id").primaryKey(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  displayName: varchar("display_name", { length: 100 }),
  activityType: varchar("activity_type", { length: 50 }).notNull(),
  titleId: integer("title_id").notNull(),
  mediaType: varchar("media_type", { length: 10 }).notNull(),
  titleName: varchar("title_name", { length: 300 }),
  posterPath: varchar("poster_path", { length: 300 }),
  rating: integer("rating"),
  seasonNumber: integer("season_number"),
  episodeNumber: integer("episode_number"),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_friend_activity_device").on(table.deviceId),
  index("idx_friend_activity_created").on(table.createdAt),
  index("idx_friend_activity_type").on(table.activityType),
]);

export const socialNotifications = pgTable("social_notifications", {
  id: serial("id").primaryKey(),
  deviceId: varchar("device_id", { length: 100 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  actorDeviceId: varchar("actor_device_id", { length: 100 }),
  actorName: varchar("actor_name", { length: 100 }),
  titleId: integer("title_id"),
  mediaType: varchar("media_type", { length: 10 }),
  titleName: varchar("title_name", { length: 200 }),
  message: text("message").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  dedupeKey: varchar("dedupe_key", { length: 200 }),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("idx_social_notif_device").on(table.deviceId),
  index("idx_social_notif_read").on(table.deviceId, table.isRead),
  uniqueIndex("idx_social_notif_dedupe").on(table.dedupeKey),
]);

export const friendSharingPrefs = pgTable("friend_sharing_prefs", {
  deviceId: varchar("device_id", { length: 100 }).primaryKey(),
  shareWatchlist: boolean("share_watchlist").notNull().default(true),
  shareWatched: boolean("share_watched").notNull().default(true),
  shareCurrentlyWatching: boolean("share_currently_watching").notNull().default(true),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertReviewSchema = z.object({
  mediaType: z.enum(["movie", "tv"]),
  mediaId: z.number().int().positive(),
  deviceId: z.string().min(1).max(100),
  displayName: z.string().min(1).max(100),
  rating: z.number().int().min(1).max(10).nullable().optional(),
  content: z.string().min(1).max(5000),
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertReview = z.infer<typeof insertReviewSchema>;
export type UserReview = typeof userReviews.$inferSelect;
export type ReferralCampaign = typeof referralCampaigns.$inferSelect;
export type Referral = typeof referrals.$inferSelect;
