import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  annualLeaveDays: integer("annual_leave_days"),
  homeCity: text("home_city").notNull().default(""),
  homeCode: text("home_code").notNull().default(""),
});

export const plans = sqliteTable("plans", {
  holidayKey: text("holiday_key").primaryKey(),
  leaveBefore: integer("leave_before").notNull().default(0),
  leaveAfter: integer("leave_after").notNull().default(0),
  destination: text("destination").notNull().default(""),
  note: text("note").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const flights = sqliteTable("flights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  holidayKey: text("holiday_key").notNull().default(""),
  airline: text("airline").notNull().default(""),
  flightNo: text("flight_no").notNull().default(""),
  fromCity: text("from_city").notNull(),
  fromCode: text("from_code").notNull().default(""),
  toCity: text("to_city").notNull(),
  toCode: text("to_code").notNull().default(""),
  departDate: text("depart_date").notNull(),
  departTime: text("depart_time").notNull().default(""),
  arriveTime: text("arrive_time").notNull().default(""),
  price: integer("price").notNull(),
  cabin: text("cabin").notNull().default(""),
  note: text("note").notNull().default(""),
  url: text("url").notNull().default(""),
  starred: integer("starred").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
