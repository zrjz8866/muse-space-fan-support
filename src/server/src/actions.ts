import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD");
const optDate = z.union([dateStr, z.literal("")]).optional().transform((v) => (v ? v : null));
const optId = z.number().int().positive().nullable().optional().transform((v) => v ?? null);
const ok = z.object({ ok: z.literal(true) });
const idRes = z.object({ id: z.number() });

const favoriteOut = z.object({
  id: z.number(), name: z.string(), birthday: z.string().nullable(),
  color: z.string(), note: z.string(),
});
const eventOut = z.object({
  id: z.number(), favoriteId: z.number().nullable(), title: z.string(),
  kind: z.string(), date: z.string(), time: z.string(), place: z.string(), note: z.string(),
});
const checkinOut = z.object({ id: z.number(), date: z.string(), note: z.string() });
const merchOut = z.object({
  id: z.number(), favoriteId: z.number().nullable(), name: z.string(),
  price: z.number().nullable(), acquiredDate: z.string().nullable(),
  photoUrl: z.string().nullable(), note: z.string(),
});
const diaryOut = z.object({
  id: z.number(), favoriteId: z.number().nullable(), date: z.string(),
  mood: z.string(), content: z.string(),
});

export const Actions = {
  getAll: defineAction({
    description: "读取手帐全部内容：喜欢的人、活动、打卡、周边与日记。",
    request: z.object({}),
    response: z.object({
      favorites: z.array(favoriteOut),
      events: z.array(eventOut),
      checkins: z.array(checkinOut),
      merch: z.array(merchOut),
      diary: z.array(diaryOut),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [favs, evs, checks, items, entries] = await Promise.all([
        db.select().from(schema.favorites).orderBy(asc(schema.favorites.id)),
        db.select().from(schema.events).orderBy(asc(schema.events.date), asc(schema.events.time)),
        db.select().from(schema.checkins).orderBy(desc(schema.checkins.date)),
        db.select().from(schema.merch).orderBy(desc(schema.merch.id)),
        db.select().from(schema.diary).orderBy(desc(schema.diary.date), desc(schema.diary.id)),
      ]);
      const merchWithPhotos = await Promise.all(
        items.map(async (m) => ({
          id: m.id, favoriteId: m.favoriteId, name: m.name, price: m.price,
          acquiredDate: m.acquiredDate, note: m.note,
          photoUrl: m.photoBlobKey ? await ctx.blobs.getUrl(m.photoBlobKey).catch(() => null) : null,
        })),
      );
      return {
        favorites: favs.map((f) => ({ id: f.id, name: f.name, birthday: f.birthday, color: f.color, note: f.note })),
        events: evs.map((e) => ({
          id: e.id, favoriteId: e.favoriteId, title: e.title, kind: e.kind,
          date: e.date, time: e.time, place: e.place, note: e.note,
        })),
        checkins: checks.map((c) => ({ id: c.id, date: c.date, note: c.note })),
        merch: merchWithPhotos,
        diary: entries.map((d) => ({
          id: d.id, favoriteId: d.favoriteId, date: d.date, mood: d.mood, content: d.content,
        })),
      };
    },
  }),

  saveFavorite: defineAction({
    description: "新增或修改一位喜欢的人的档案（名字、生日、应援色、备注）。",
    request: z.object({
      id: z.number().int().positive().nullable().optional(),
      name: z.string().trim().min(1, "请填写名字").max(40),
      birthday: optDate,
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#e75480"),
      note: z.string().max(500).default(""),
    }),
    response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { name: args.name, birthday: args.birthday, color: args.color, note: args.note };
      let id = args.id ?? null;
      if (id) {
        await db.update(schema.favorites).set(values).where(eq(schema.favorites.id, id));
      } else {
        const [row] = await db.insert(schema.favorites).values(values).returning();
        if (!row) throw new Error("保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteFavorite: defineAction({
    description: "删除一位喜欢的人的档案，关联的活动、周边与日记保留但取消关联。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      await db.batch([
        db.update(schema.events).set({ favoriteId: null }).where(eq(schema.events.favoriteId, args.id)),
        db.update(schema.merch).set({ favoriteId: null }).where(eq(schema.merch.favoriteId, args.id)),
        db.update(schema.diary).set({ favoriteId: null }).where(eq(schema.diary.favoriteId, args.id)),
        db.delete(schema.favorites).where(eq(schema.favorites.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveEvent: defineAction({
    description: "新增或修改一个活动日程（演唱会、直播、发售等）。",
    request: z.object({
      id: z.number().int().positive().nullable().optional(),
      favoriteId: optId,
      title: z.string().trim().min(1, "请填写活动名称").max(80),
      kind: z.enum(["演唱会", "直播", "发售", "见面会", "生日", "其他"]).default("其他"),
      date: dateStr,
      time: z.string().max(20).default(""),
      place: z.string().max(80).default(""),
      note: z.string().max(500).default(""),
    }),
    response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        favoriteId: args.favoriteId, title: args.title, kind: args.kind,
        date: args.date, time: args.time, place: args.place, note: args.note,
      };
      let id = args.id ?? null;
      if (id) {
        await db.update(schema.events).set(values).where(eq(schema.events.id, id));
      } else {
        const [row] = await db.insert(schema.events).values(values).returning();
        if (!row) throw new Error("保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteEvent: defineAction({
    description: "删除一个活动日程。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.events).where(eq(schema.events.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleCheckin: defineAction({
    description: "为某一天打卡或取消打卡，可附一句备注。",
    request: z.object({ date: dateStr, note: z.string().max(200).default("") }),
    response: z.object({ checked: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.checkins).where(eq(schema.checkins.date, args.date));
      if (existing.length > 0) {
        await db.delete(schema.checkins).where(eq(schema.checkins.date, args.date));
        ctx.invalidateQueries();
        return { checked: false };
      }
      await db.insert(schema.checkins).values({ date: args.date, note: args.note });
      ctx.invalidateQueries();
      return { checked: true };
    },
  }),

  saveMerch: defineAction({
    description: "新增或修改一件周边收藏，可附照片（base64）。",
    request: z.object({
      id: z.number().int().positive().nullable().optional(),
      favoriteId: optId,
      name: z.string().trim().min(1, "请填写周边名称").max(80),
      price: z.number().min(0).max(10000000).nullable().optional().transform((v) => v ?? null),
      acquiredDate: optDate,
      note: z.string().max(500).default(""),
      photo: z.object({
        dataBase64: z.string().max(8_000_000),
        mimeType: z.string().max(60),
      }).nullable().optional(),
      removePhoto: z.boolean().default(false),
    }),
    response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let photoBlobKey: string | null | undefined = undefined;
      if (args.photo) {
        const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
        if (!allowed.includes(args.photo.mimeType)) throw new Error("照片格式不支持，请换一张图片");
        const bytes = Uint8Array.from(atob(args.photo.dataBase64), (c) => c.charCodeAt(0));
        photoBlobKey = `merch/${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        await ctx.blobs.put(photoBlobKey, bytes, { contentType: args.photo.mimeType });
      } else if (args.removePhoto) {
        photoBlobKey = null;
      }
      const base = {
        favoriteId: args.favoriteId, name: args.name, price: args.price,
        acquiredDate: args.acquiredDate, note: args.note,
      };
      let id = args.id ?? null;
      if (id) {
        await db.update(schema.merch)
          .set(photoBlobKey === undefined ? base : { ...base, photoBlobKey })
          .where(eq(schema.merch.id, id));
      } else {
        const [row] = await db.insert(schema.merch)
          .values({ ...base, photoBlobKey: photoBlobKey ?? null }).returning();
        if (!row) throw new Error("保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteMerch: defineAction({
    description: "删除一件周边收藏记录。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.merch).where(eq(schema.merch.id, args.id));
      await db.delete(schema.merch).where(eq(schema.merch.id, args.id));
      if (row?.photoBlobKey) await ctx.blobs.delete(row.photoBlobKey).catch(() => undefined);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveDiary: defineAction({
    description: "新增或修改一篇心情日记。",
    request: z.object({
      id: z.number().int().positive().nullable().optional(),
      favoriteId: optId,
      date: dateStr,
      mood: z.enum(["开心", "心动", "期待", "感动", "平静", "想念"]).default("开心"),
      content: z.string().trim().min(1, "写点什么吧").max(2000),
    }),
    response: idRes,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = { favoriteId: args.favoriteId, date: args.date, mood: args.mood, content: args.content };
      let id = args.id ?? null;
      if (id) {
        await db.update(schema.diary).set(values).where(eq(schema.diary.id, id));
      } else {
        const [row] = await db.insert(schema.diary).values(values).returning();
        if (!row) throw new Error("保存失败，请重试");
        id = row.id;
      }
      ctx.invalidateQueries();
      return { id };
    },
  }),

  deleteDiary: defineAction({
    description: "删除一篇心情日记。",
    request: z.object({ id: z.number().int().positive() }),
    response: ok,
    async handler(ctx, args): Promise<z.infer<typeof ok>> {
      await ctx.db<typeof schema>().delete(schema.diary).where(eq(schema.diary.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
