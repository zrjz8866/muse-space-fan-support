import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const favorites = sqliteTable("favorites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  birthday: text("birthday"),
  color: text("color").notNull().default("#e75480"),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  favoriteId: integer("favorite_id"),
  title: text("title").notNull(),
  kind: text("kind").notNull().default("其他"),
  date: text("date").notNull(),
  time: text("time").notNull().default(""),
  place: text("place").notNull().default(""),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const checkins = sqliteTable("checkins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull().unique(),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const merch = sqliteTable("merch", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  favoriteId: integer("favorite_id"),
  name: text("name").notNull(),
  price: real("price"),
  acquiredDate: text("acquired_date"),
  photoBlobKey: text("photo_blob_key"),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

export const diary = sqliteTable("diary", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  favoriteId: integer("favorite_id"),
  date: text("date").notNull(),
  mood: text("mood").notNull().default("开心"),
  content: text("content").notNull(),
  createdAt: createdAt(),
});
