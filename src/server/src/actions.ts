import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const holidayKey = z.enum([
  "newyear",
  "spring",
  "qingming",
  "labour",
  "dragon",
  "midautumn",
  "national",
]);

const flightFields = {
  holidayKey: z.union([holidayKey, z.literal("")]).default(""),
  airline: z.string().trim().max(30).default(""),
  flightNo: z.string().trim().max(12).default(""),
  fromCity: z.string().trim().min(1, "请填出发城市").max(20),
  fromCode: z.string().trim().max(4).default(""),
  toCity: z.string().trim().min(1, "请填到达城市").max(20),
  toCode: z.string().trim().max(4).default(""),
  departDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "请选择出发日期"),
  departTime: z.string().trim().max(5).default(""),
  arriveTime: z.string().trim().max(5).default(""),
  price: z.number().int().min(0).max(1000000),
  cabin: z.string().trim().max(12).default(""),
  note: z.string().trim().max(120).default(""),
  url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^https?:\/\//.test(v), "链接需以 http:// 或 https:// 开头")
    .default(""),
};

const flightOut = z.object({
  id: z.number(),
  holidayKey: z.string(),
  airline: z.string(),
  flightNo: z.string(),
  fromCity: z.string(),
  fromCode: z.string(),
  toCity: z.string(),
  toCode: z.string(),
  departDate: z.string(),
  departTime: z.string(),
  arriveTime: z.string(),
  price: z.number(),
  cabin: z.string(),
  note: z.string(),
  url: z.string(),
  starred: z.boolean(),
});

const planOut = z.object({
  holidayKey: z.string(),
  leaveBefore: z.number(),
  leaveAfter: z.number(),
  destination: z.string(),
  note: z.string(),
});

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description: "读取年假设置、已保存的拼假计划与收藏的机票。",
    request: z.object({}),
    response: z.object({
      settings: z.object({
        annualLeaveDays: z.number().nullable(),
        homeCity: z.string(),
        homeCode: z.string(),
      }),
      plans: z.array(planOut),
      flights: z.array(flightOut),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [settingRows, planRows, flightRows] = await Promise.all([
        db.select().from(schema.settings).where(eq(schema.settings.id, 1)),
        db.select().from(schema.plans),
        db.select().from(schema.flights).orderBy(asc(schema.flights.price), asc(schema.flights.id)),
      ]);
      const s = settingRows[0];
      return {
        settings: {
          annualLeaveDays: s?.annualLeaveDays ?? null,
          homeCity: s?.homeCity ?? "",
          homeCode: s?.homeCode ?? "",
        },
        plans: planRows.map((p) => ({
          holidayKey: p.holidayKey,
          leaveBefore: p.leaveBefore,
          leaveAfter: p.leaveAfter,
          destination: p.destination,
          note: p.note,
        })),
        flights: flightRows.map((f) => ({
          id: f.id,
          holidayKey: f.holidayKey,
          airline: f.airline,
          flightNo: f.flightNo,
          fromCity: f.fromCity,
          fromCode: f.fromCode,
          toCity: f.toCity,
          toCode: f.toCode,
          departDate: f.departDate,
          departTime: f.departTime,
          arriveTime: f.arriveTime,
          price: f.price,
          cabin: f.cabin,
          note: f.note,
          url: f.url,
          starred: f.starred === 1,
        })),
      };
    },
  }),

  saveSettings: defineAction({
    description: "保存年假总天数与常出发城市。",
    request: z.object({
      annualLeaveDays: z.number().int().min(0).max(60).nullable(),
      homeCity: z.string().trim().max(20),
      homeCode: z.string().trim().max(4),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const values = {
        id: 1,
        annualLeaveDays: args.annualLeaveDays,
        homeCity: args.homeCity,
        homeCode: args.homeCode.toUpperCase(),
      };
      await db
        .insert(schema.settings)
        .values(values)
        .onConflictDoUpdate({ target: schema.settings.id, set: values });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  savePlan: defineAction({
    description: "保存某个假期的拼假方案（假期前后各请几天、目的地与备注）。",
    request: z.object({
      holidayKey,
      leaveBefore: z.number().int().min(0).max(15),
      leaveAfter: z.number().int().min(0).max(15),
      destination: z.string().trim().max(30),
      note: z.string().trim().max(120),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const values = { ...args, updatedAt: new Date() };
      await db
        .insert(schema.plans)
        .values(values)
        .onConflictDoUpdate({ target: schema.plans.holidayKey, set: values });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deletePlan: defineAction({
    description: "删除某个假期的已保存拼假方案。",
    request: z.object({ holidayKey }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.plans).where(eq(schema.plans.holidayKey, args.holidayKey));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addFlight: defineAction({
    description: "收藏一条手动录入的机票价格用于比价。",
    request: z.object(flightFields),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.flights)
        .values({
          ...args,
          fromCode: args.fromCode.toUpperCase(),
          toCode: args.toCode.toUpperCase(),
        })
        .returning({ id: schema.flights.id });
      if (!row) throw new Error("保存失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateFlight: defineAction({
    description: "修改一条已收藏的机票。",
    request: z.object({ id: z.number().int().positive(), ...flightFields }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const { id, ...rest } = args;
      await db
        .update(schema.flights)
        .set({
          ...rest,
          fromCode: rest.fromCode.toUpperCase(),
          toCode: rest.toCode.toUpperCase(),
        })
        .where(eq(schema.flights.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteFlight: defineAction({
    description: "删除一条已收藏的机票。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.flights).where(eq(schema.flights.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleStar: defineAction({
    description: "星标或取消星标一条收藏机票。",
    request: z.object({ id: z.number().int().positive(), starred: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.flights)
        .set({ starred: args.starred ? 1 : 0 })
        .where(eq(schema.flights.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
