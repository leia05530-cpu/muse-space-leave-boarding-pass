import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Minus,
  Pencil,
  Plane,
  Plus,
  Star,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  HOLIDAYS,
  SOURCE_URL,
  computeStreak,
  dayKind,
  diffDays,
  fmtDate,
  fmtDateWeek,
  holidayOf,
  nextHoliday,
  parseDate,
  presetsFor,
  todayISO,
  toISO,
  weekLabel,
  type Holiday,
  type HolidayKey,
} from "./holidays";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Plan = State["plans"][number];
type Flight = State["flights"][number];

interface Draft {
  leaveBefore: number;
  leaveAfter: number;
  destination: string;
  note: string;
}

type Tab = "plan" | "calendar" | "flights";

const EMPTY_DRAFT: Draft = { leaveBefore: 0, leaveAfter: 0, destination: "", note: "" };

function draftOf(plan: Plan | undefined): Draft {
  if (!plan) return EMPTY_DRAFT;
  return {
    leaveBefore: plan.leaveBefore,
    leaveAfter: plan.leaveAfter,
    destination: plan.destination,
    note: plan.note,
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return (
    a.leaveBefore === b.leaveBefore &&
    a.leaveAfter === b.leaveAfter &&
    a.destination === b.destination &&
    a.note === b.note
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const today = todayISO();
  const [tab, setTab] = useState<Tab>("plan");
  const [focusKey, setFocusKey] = useState<HolidayKey>(() => nextHoliday(todayISO()).key);
  const [edits, setEdits] = useState<Partial<Record<HolidayKey, Draft>>>({});
  const [notice, setNotice] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const fail = (e: unknown) =>
    setNotice(e instanceof Error ? e.message : "操作失败，请重试");

  const savePlan = useMutation({
    mutationFn: (args: { holidayKey: HolidayKey } & Draft) => api.savePlan(args),
    onSuccess: (_data, args) => {
      setEdits((prev) => ({ ...prev, [args.holidayKey]: undefined }));
      setNotice("拼假方案已保存");
    },
    onError: fail,
    onSettled: invalidate,
  });
  const deletePlan = useMutation({
    mutationFn: (holidayKey: HolidayKey) => api.deletePlan({ holidayKey }),
    onSuccess: (_data, holidayKey) => {
      setEdits((prev) => ({ ...prev, [holidayKey]: undefined }));
      setNotice("已删除该假期的方案");
    },
    onError: fail,
    onSettled: invalidate,
  });

  const data = state.data;
  const focus = HOLIDAYS.find((h) => h.key === focusKey) ?? HOLIDAYS[0]!;
  const savedPlan = data?.plans.find((p) => p.holidayKey === focusKey);
  const draft = edits[focusKey] ?? draftOf(savedPlan);
  const setDraft = (d: Draft) => setEdits((prev) => ({ ...prev, [focusKey]: d }));

  const usedLeave = (data?.plans ?? []).reduce((s, p) => s + p.leaveBefore + p.leaveAfter, 0);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--on-bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32">
        <header className="flex items-end justify-between gap-3 pb-4 pt-5">
          <div>
            <p className="mono text-xs tracking-[0.3em] text-[var(--on-bg-dim)]">
              2027 · BOARDING PASS
            </p>
            <h1 className="mt-1 text-2xl font-bold">拼假登机牌</h1>
          </div>
          <p className="pb-1 text-right text-xs leading-5 text-[var(--on-bg-dim)]">
            全年放假 29 天
            <br />
            调休上班 5 天
          </p>
        </header>

        {state.isPending && <p className="py-16 text-center text-sm">正在检票…</p>}
        {state.error && (
          <div className="rounded-2xl bg-[var(--surface)] p-5 text-[var(--text)]">
            <p className="text-sm">数据没加载出来。</p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
            >
              重新加载
            </button>
          </div>
        )}

        {data && (
          <>
            <BoardingPass
              holiday={focus}
              draft={draft}
              saved={!!savedPlan}
              dirty={!sameDraft(draft, draftOf(savedPlan))}
              homeCity={data.settings.homeCity}
              homeCode={data.settings.homeCode}
              today={today}
            />

            {tab === "plan" && (
              <PlanTab
                data={data}
                focus={focus}
                draft={draft}
                setDraft={setDraft}
                savedPlan={savedPlan}
                usedLeave={usedLeave}
                today={today}
                onFocus={(key) => {
                  setFocusKey(key);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onSave={() => savePlan.mutate({ holidayKey: focusKey, ...draft })}
                saving={savePlan.isPending}
                onDelete={() => deletePlan.mutate(focusKey)}
                setNotice={setNotice}
                fail={fail}
                invalidate={invalidate}
              />
            )}
            {tab === "calendar" && (
              <CalendarTab data={data} today={today} initialMonth={focus.start.slice(0, 7)} />
            )}
            {tab === "flights" && (
              <FlightsTab data={data} focusKey={focusKey} setNotice={setNotice} fail={fail} invalidate={invalidate} />
            )}

            <footer className="mt-10 text-xs leading-5 text-[var(--on-bg-dim)]">
              放假安排依据国务院办公厅《关于2027年部分节假日安排的通知》（国办发明电〔2026〕10号）。
              <a
                href={SOURCE_URL}
                target="_blank"
                rel="noreferrer"
                className="ml-1 inline-flex items-center gap-0.5 underline underline-offset-2"
              >
                查看通知原文 <ExternalLink size={12} aria-hidden />
              </a>
            </footer>
          </>
        )}
      </main>

      {notice && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center justify-between gap-3 rounded-full bg-[var(--surface)] px-4 py-2.5 text-sm text-[var(--text)] shadow-lg"
        >
          <span>{notice}</span>
          <button type="button" aria-label="关闭提示" onClick={() => setNotice("")} className="shrink-0">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      <nav
        aria-label="主导航"
        className="pb-safe fixed inset-x-0 bottom-0 z-10 border-t border-white/10 bg-[var(--bg-deep)]/95 backdrop-blur"
      >
        <div className="mx-auto grid max-w-3xl grid-cols-3">
          {(
            [
              { key: "plan", label: "拼假", Icon: Ticket },
              { key: "calendar", label: "月历", Icon: CalendarDays },
              { key: "flights", label: "机票比价", Icon: Plane },
            ] as const
          ).map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium ${
                tab === key ? "text-[var(--accent)]" : "text-[var(--on-bg-dim)]"
              }`}
            >
              <Icon size={22} aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

/* ---------------- 登机牌票面 ---------------- */

function BoardingPass({
  holiday,
  draft,
  saved,
  dirty,
  homeCity,
  homeCode,
  today,
}: {
  holiday: Holiday;
  draft: Draft;
  saved: boolean;
  dirty: boolean;
  homeCity: string;
  homeCode: string;
  today: string;
}) {
  const streak = computeStreak(holiday, draft.leaveBefore, draft.leaveAfter);
  const holidayDays = diffDays(holiday.start, holiday.end) + 1;
  const countdown = diffDays(today, holiday.start);
  const countdownLabel =
    today > holiday.end
      ? "已结束"
      : countdown > 0
        ? `${countdown} 天后`
        : "假期进行中";
  const fromCode = homeCode || "HOME";
  const toCode = draft.destination.trim() ? "TRIP" : holiday.code;

  return (
    <section
      aria-label={`${holiday.name}登机牌`}
      className="overflow-hidden rounded-3xl bg-[var(--surface)] text-[var(--text)] shadow-xl"
    >
      <div className="flex items-center justify-between bg-[var(--bg-deep)] px-5 py-2.5 text-[var(--on-bg)]">
        <span className="mono text-xs tracking-[0.25em]">拼假登机牌 · BOARDING PASS</span>
        <span className="mono text-xs">HOL-2027-{holiday.code}</span>
      </div>

      <div className="flex flex-col sm:flex-row">
        <div className="min-w-0 flex-1 px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="mono text-3xl font-bold leading-none">{fromCode}</p>
              <p className="mt-1 truncate text-xs text-[var(--dim)]">{homeCity || "出发地（在下方设置）"}</p>
            </div>
            <div className="flex flex-1 items-center gap-1 px-1 text-[var(--accent)]" aria-hidden>
              <span className="h-px flex-1 bg-[var(--border)]" />
              <Plane size={20} className="rotate-45" />
              <span className="h-px flex-1 bg-[var(--border)]" />
            </div>
            <div className="min-w-0 text-right">
              <p className="mono text-3xl font-bold leading-none">{toCode}</p>
              <p className="mt-1 truncate text-xs text-[var(--dim)]">
                {draft.destination.trim() || `${holiday.name}假期`}
              </p>
            </div>
          </div>

          <p className="mt-4 text-lg font-bold">
            {holiday.name} · {fmtDateWeek(streak.start)} → {fmtDateWeek(streak.end)}
          </p>
          <p className="mt-0.5 text-xs text-[var(--dim)]">{holiday.note}</p>

          <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
            {[
              { label: "法定放假", value: `${holidayDays} 天` },
              { label: "请年假", value: `${streak.leaveDays} 天`, accent: streak.leaveDays > 0 },
              { label: "连休", value: `${streak.totalDays} 天`, go: true },
              { label: "距假期", value: countdownLabel },
            ].map((f) => (
              <div key={f.label} className="rounded-xl bg-[var(--surface-alt)] px-1 py-2">
                <dt className="text-[11px] text-[var(--dim)]">{f.label}</dt>
                <dd
                  className={`mono mt-0.5 text-base font-bold ${
                    f.accent ? "text-[var(--accent)]" : f.go ? "text-[var(--go)]" : ""
                  }`}
                >
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>

          {streak.leaveDates.length > 0 && (
            <p className="mt-3 text-xs leading-5 text-[var(--dim)]">
              请假日：
              {streak.leaveDates.map((d) => `${fmtDate(d)}(${weekLabel(d).slice(1)})`).join("、")}
            </p>
          )}
        </div>

        <div className="perf-x mx-5 sm:hidden" aria-hidden />
        <div className="perf-y my-4 hidden sm:block" aria-hidden />

        <div className="relative flex shrink-0 flex-row items-center justify-between gap-3 px-5 py-4 sm:w-36 sm:flex-col sm:justify-center sm:text-center">
          <div
            aria-hidden
            className={`rotate-[-8deg] rounded-md border-2 px-2 py-0.5 text-xs font-bold tracking-widest ${
              saved && !dirty
                ? "border-[var(--go)] text-[var(--go)]"
                : "border-[var(--accent)] text-[var(--accent)]"
            }`}
          >
            {saved && !dirty ? "已规划" : dirty ? "待保存" : "未规划"}
          </div>
          <div>
            <p className="mono text-xs text-[var(--dim)]">SEAT</p>
            <p className="mono text-xl font-bold">{streak.totalDays}A</p>
          </div>
          <div className="barcode h-10 w-24 text-[var(--text)] sm:w-full" aria-hidden />
          <p className="mono hidden text-[10px] text-[var(--dim)] sm:block">
            {streak.start.replaceAll("-", "")}
            {holiday.code}
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 拼假页 ---------------- */

function PlanTab({
  data,
  focus,
  draft,
  setDraft,
  savedPlan,
  usedLeave,
  today,
  onFocus,
  onSave,
  saving,
  onDelete,
  setNotice,
  fail,
  invalidate,
}: {
  data: State;
  focus: Holiday;
  draft: Draft;
  setDraft: (d: Draft) => void;
  savedPlan: Plan | undefined;
  usedLeave: number;
  today: string;
  onFocus: (key: HolidayKey) => void;
  onSave: () => void;
  saving: boolean;
  onDelete: () => void;
  setNotice: (s: string) => void;
  fail: (e: unknown) => void;
  invalidate: () => void;
}) {
  const presets = useMemo(() => presetsFor(focus), [focus]);
  const dirty = !sameDraft(draft, draftOf(savedPlan));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const copySummary = async () => {
    const lines = ["【2027 拼假计划】"];
    for (const h of HOLIDAYS) {
      const p = data.plans.find((x) => x.holidayKey === h.key);
      if (!p) continue;
      const s = computeStreak(h, p.leaveBefore, p.leaveAfter);
      lines.push(
        `${h.name}：${fmtDateWeek(s.start)} → ${fmtDateWeek(s.end)}，连休 ${s.totalDays} 天` +
          (s.leaveDays ? `（请年假 ${s.leaveDays} 天：${s.leaveDates.map(fmtDate).join("、")}）` : "（不请假）") +
          (p.destination ? `，去${p.destination}` : ""),
      );
    }
    if (lines.length === 1) {
      setNotice("还没有已保存的方案，先保存一个再复制");
      return;
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setNotice("计划已复制，可粘贴到备忘录或发给同行人");
    } catch {
      setNotice("复制失败，请长按页面文字手动复制");
    }
  };

  return (
    <div className="mt-5 space-y-5">
      <LeaveBalance data={data} usedLeave={usedLeave} setNotice={setNotice} fail={fail} invalidate={invalidate} />

      <section aria-label={`${focus.name}拼假方案`} className="rounded-3xl bg-[var(--surface)] p-5 text-[var(--text)]">
        <h2 className="text-base font-bold">{focus.name}怎么拼</h2>
        <p className="mt-1 text-xs text-[var(--dim)]">点一档推荐拼法，或用步进器自己调前后请假天数。</p>

        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map((p) => {
            const active = draft.leaveBefore === p.leaveBefore && draft.leaveAfter === p.leaveAfter;
            const total = p.leaveBefore + p.leaveAfter;
            return (
              <button
                key={total}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft({ ...draft, leaveBefore: p.leaveBefore, leaveAfter: p.leaveAfter })}
                className={`rounded-full px-3.5 py-2 text-sm font-medium ${
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-alt)] text-[var(--text)]"
                }`}
              >
                {total === 0 ? "不请假" : `请 ${total} 天`}
                <span className="mono ml-1.5 font-bold">连休 {p.streak.totalDays} 天</span>
                {total > 0 && (
                  <span className="ml-1 text-xs opacity-80">
                    前{p.leaveBefore}后{p.leaveAfter}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Stepper
            label="假期前请假"
            value={draft.leaveBefore}
            onChange={(v) => setDraft({ ...draft, leaveBefore: v })}
          />
          <Stepper
            label="假期后请假"
            value={draft.leaveAfter}
            onChange={(v) => setDraft({ ...draft, leaveAfter: v })}
          />
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--dim)]">
            想去哪（可选）
            <input
              {...FIELDS.savePlan.destination}
              aria-label="目的地"
              value={draft.destination}
              onChange={(e) => setDraft({ ...draft, destination: e.target.value })}
              placeholder="如：大理、东京、回家"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--dim)]">
            备注（可选）
            <input
              {...FIELDS.savePlan.note}
              aria-label="备注"
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
              placeholder="如：等机票降价再订"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !dirty}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-40"
          >
            <Check size={16} aria-hidden />
            {saving ? "保存中…" : dirty ? "保存这个方案" : "已保存"}
          </button>
          {savedPlan &&
            (confirmDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDelete();
                  }}
                  className="rounded-full bg-red-600 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  确认删除
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm"
                >
                  取消
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm text-[var(--dim)]"
              >
                <Trash2 size={15} aria-hidden /> 删除方案
              </button>
            ))}
          <button
            type="button"
            onClick={copySummary}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm font-medium"
          >
            <Copy size={15} aria-hidden /> 复制全年计划
          </button>
        </div>
      </section>

      <section aria-label="2027 全部假期">
        <h2 className="px-1 text-base font-bold">2027 全部假期</h2>
        <div className="mt-3 space-y-2.5">
          {HOLIDAYS.map((h) => {
            const plan = data.plans.find((p) => p.holidayKey === h.key);
            const streak = plan ? computeStreak(h, plan.leaveBefore, plan.leaveAfter) : null;
            const best = presetsFor(h).at(-1);
            const days = diffDays(h.start, h.end) + 1;
            const countdown = diffDays(today, h.start);
            const active = h.key === focus.key;
            return (
              <button
                key={h.key}
                type="button"
                aria-pressed={active}
                onClick={() => onFocus(h.key)}
                className={`flex w-full items-center gap-3 rounded-2xl p-4 text-left text-[var(--text)] ${
                  active
                    ? "bg-[var(--surface)] ring-2 ring-[var(--accent)]"
                    : "bg-[var(--surface)]/85"
                }`}
              >
                <span className="mono w-12 shrink-0 text-center">
                  <span className="block text-lg font-bold leading-none">{h.code}</span>
                  <span className="mt-1 block text-[10px] text-[var(--dim)]">
                    {today > h.end ? "已结束" : countdown > 0 ? `${countdown}天后` : "进行中"}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-bold">{h.name}</span>
                    <span className="text-xs text-[var(--dim)]">
                      {fmtDateWeek(h.start)} → {fmtDateWeek(h.end)} · 放假 {days} 天
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-[var(--dim)]">
                    {streak
                      ? `已规划：请 ${streak.leaveDays} 天连休 ${streak.totalDays} 天${plan?.destination ? ` · 去${plan.destination}` : ""}`
                      : best
                        ? `最划算拼法：请 ${best.leaveBefore + best.leaveAfter} 天连休 ${best.streak.totalDays} 天`
                        : h.note}
                  </span>
                </span>
                {streak ? (
                  <span className="mono shrink-0 rounded-full bg-[var(--go)]/15 px-2.5 py-1 text-xs font-bold text-[var(--go)]">
                    连休 {streak.totalDays}
                  </span>
                ) : (
                  <ChevronRight size={18} className="shrink-0 text-[var(--dim)]" aria-hidden />
                )}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Stepper({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="rounded-2xl bg-[var(--surface-alt)] p-3">
      <p className="text-xs font-medium text-[var(--dim)]">{label}</p>
      <div className="mt-1.5 flex items-center justify-between">
        <button
          type="button"
          aria-label={`${label}减少一天`}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] disabled:opacity-35"
        >
          <Minus size={18} aria-hidden />
        </button>
        <span className="mono text-xl font-bold">
          {value}
          <span className="ml-0.5 text-xs font-normal text-[var(--dim)]">天</span>
        </span>
        <button
          type="button"
          aria-label={`${label}增加一天`}
          disabled={value >= 15}
          onClick={() => onChange(Math.min(15, value + 1))}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface)] disabled:opacity-35"
        >
          <Plus size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}

function LeaveBalance({
  data,
  usedLeave,
  setNotice,
  fail,
  invalidate,
}: {
  data: State;
  usedLeave: number;
  setNotice: (s: string) => void;
  fail: (e: unknown) => void;
  invalidate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState("");
  const [homeCity, setHomeCity] = useState("");
  const [homeCode, setHomeCode] = useState("");
  const total = data.settings.annualLeaveDays;

  const save = useMutation({
    mutationFn: () =>
      api.saveSettings({
        annualLeaveDays: days.trim() === "" ? null : Number(days),
        homeCity: homeCity.trim(),
        homeCode: homeCode.trim(),
      }),
    onSuccess: () => {
      setEditing(false);
      setNotice("设置已保存");
    },
    onError: fail,
    onSettled: invalidate,
  });

  const openEdit = () => {
    setDays(total == null ? "" : String(total));
    setHomeCity(data.settings.homeCity);
    setHomeCode(data.settings.homeCode);
    setEditing(true);
  };

  const remaining = total == null ? null : total - usedLeave;
  const pct = total && total > 0 ? Math.min(100, (usedLeave / total) * 100) : 0;

  return (
    <section aria-label="年假余额" className="rounded-3xl bg-[var(--surface)] p-5 text-[var(--text)]">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold">年假余额</h2>
        {!editing && (
          <button
            type="button"
            onClick={openEdit}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3.5 py-1.5 text-xs font-medium"
          >
            <Pencil size={13} aria-hidden /> {total == null ? "设置年假" : "修改"}
          </button>
        )}
      </div>

      {editing ? (
        <form
          className="mt-3 grid gap-3 sm:grid-cols-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <label className="block text-xs font-medium text-[var(--dim)]">
            全年年假（天）
            <input
              {...FIELDS.saveSettings.annualLeaveDays}
              aria-label="全年年假天数"
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value)}
              placeholder="如 10"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--dim)]">
            常出发城市
            <input
              {...FIELDS.saveSettings.homeCity}
              aria-label="常出发城市"
              value={homeCity}
              onChange={(e) => setHomeCity(e.target.value)}
              placeholder="如：上海"
              className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--text)]"
            />
          </label>
          <label className="block text-xs font-medium text-[var(--dim)]">
            机场代码（可选）
            <input
              {...FIELDS.saveSettings.homeCode}
              aria-label="出发机场代码"
              value={homeCode}
              onChange={(e) => setHomeCode(e.target.value.toUpperCase())}
              placeholder="如 PVG"
              className="mono mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm uppercase text-[var(--text)]"
            />
          </label>
          <div className="flex gap-2 sm:col-span-3">
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            >
              {save.isPending ? "保存中…" : "保存设置"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2 text-sm"
            >
              取消
            </button>
          </div>
        </form>
      ) : total == null ? (
        <p className="mt-2 text-sm text-[var(--dim)]">
          已规划请假 <span className="mono font-bold text-[var(--accent)]">{usedLeave}</span> 天。
          设置全年年假天数后，这里会显示还剩多少、够不够拼。
        </p>
      ) : (
        <div className="mt-2">
          <p className="text-sm">
            已规划 <span className="mono font-bold text-[var(--accent)]">{usedLeave}</span> / {total} 天，
            {remaining != null && remaining >= 0 ? (
              <>
                还剩 <span className="mono font-bold text-[var(--go)]">{remaining}</span> 天
              </>
            ) : (
              <span className="font-bold text-[var(--accent)]">超出 {Math.abs(remaining ?? 0)} 天，拼过头了</span>
            )}
          </p>
          <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
            <div
              className={`h-full rounded-full ${remaining != null && remaining < 0 ? "bg-[var(--accent)]" : "bg-[var(--go)]"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- 月历页 ---------------- */

function CalendarTab({
  data,
  today,
  initialMonth,
}: {
  data: State;
  today: string;
  initialMonth: string;
}) {
  const [month, setMonth] = useState(() =>
    initialMonth >= "2026-12" && initialMonth <= "2027-12" ? initialMonth : "2027-01",
  );
  const [selected, setSelected] = useState<string | null>(null);

  const leaveDates = useMemo(() => {
    const set = new Set<string>();
    for (const p of data.plans) {
      const h = HOLIDAYS.find((x) => x.key === p.holidayKey);
      if (!h) continue;
      for (const d of computeStreak(h, p.leaveBefore, p.leaveAfter).leaveDates) set.add(d);
    }
    return set;
  }, [data.plans]);

  const [y = 2027, m = 1] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const leadBlanks = (first.getDay() + 6) % 7; // 周一为首列
  const cells: (string | null)[] = [
    ...Array.from({ length: leadBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toISO(new Date(y, m - 1, i + 1))),
  ];

  const shiftMonth = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    if (key >= "2026-12" && key <= "2027-12") setMonth(key);
  };

  const monthDays = cells.filter((c): c is string => c != null);
  const holidayCount = monthDays.filter((d) => dayKind(d) === "holiday").length;
  const makeupCount = monthDays.filter((d) => dayKind(d) === "makeup").length;
  const leaveCount = monthDays.filter((d) => leaveDates.has(d)).length;

  const describe = (iso: string): string => {
    const h = holidayOf(iso);
    if (leaveDates.has(iso)) return `${fmtDateWeek(iso)} · 已规划请年假`;
    if (h) return `${fmtDateWeek(iso)} · ${h.name}放假`;
    const kind = dayKind(iso);
    if (kind === "makeup") return `${fmtDateWeek(iso)} · 调休上班（周末要上班）`;
    if (kind === "weekend") return `${fmtDateWeek(iso)} · 周末休息`;
    return `${fmtDateWeek(iso)} · 工作日`;
  };

  return (
    <div className="mt-5 space-y-4">
      <section aria-label="拼假月历" className="rounded-3xl bg-[var(--surface)] p-5 text-[var(--text)]">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="上一个月"
            disabled={month <= "2026-12"}
            onClick={() => shiftMonth(-1)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] disabled:opacity-35"
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <h2 className="mono text-lg font-bold">
            {y} 年 {m} 月
          </h2>
          <button
            type="button"
            aria-label="下一个月"
            disabled={month >= "2027-12"}
            onClick={() => shiftMonth(1)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] disabled:opacity-35"
          >
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <p className="mt-1 text-center text-xs text-[var(--dim)]">
          本月放假 {holidayCount} 天
          {makeupCount > 0 && ` · 调休上班 ${makeupCount} 天`}
          {leaveCount > 0 && ` · 已规划请假 ${leaveCount} 天`}
        </p>

        <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--dim)]">
          {["一", "二", "三", "四", "五", "六", "日"].map((d) => (
            <span key={d} className="py-1">
              周{d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((iso, i) => {
            if (!iso) return <span key={`blank-${i}`} aria-hidden />;
            const kind = dayKind(iso);
            const isLeave = leaveDates.has(iso);
            const h = holidayOf(iso);
            const label = isLeave ? "请" : kind === "holiday" ? "休" : kind === "makeup" ? "班" : "";
            return (
              <button
                key={iso}
                type="button"
                aria-label={describe(iso)}
                aria-pressed={selected === iso}
                onClick={() => setSelected(iso)}
                className={`flex min-h-12 flex-col items-center justify-center rounded-xl py-1 ${
                  isLeave
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : kind === "holiday"
                      ? "bg-[var(--go)]/18 text-[var(--text)]"
                      : kind === "makeup"
                        ? "bg-[var(--accent)]/12 text-[var(--text)] ring-1 ring-inset ring-[var(--accent)]/50"
                        : kind === "weekend"
                          ? "text-[var(--dim)]"
                          : "text-[var(--text)]"
                } ${selected === iso ? "ring-2 ring-[var(--bg)]" : ""} ${
                  iso === today ? "font-black underline decoration-2 underline-offset-4" : ""
                }`}
              >
                <span className="mono text-sm font-semibold leading-none">
                  {parseDate(iso).getDate()}
                </span>
                <span className="mt-0.5 h-3.5 text-[10px] leading-none">
                  {h && iso === h.start ? h.name.slice(0, 2) : label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-[var(--dim)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[var(--go)]/40" aria-hidden /> 法定放假
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[var(--accent)]" aria-hidden /> 已规划请假
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded bg-[var(--accent)]/15 ring-1 ring-inset ring-[var(--accent)]/60" aria-hidden />
            调休上班
          </span>
          <span>点任意一天看说明</span>
        </div>

        {selected && (
          <p role="status" className="mt-3 rounded-xl bg-[var(--surface-alt)] px-3.5 py-2.5 text-sm">
            {describe(selected)}
            {selected === today && " · 今天"}
          </p>
        )}
      </section>

      <section aria-label="调休上班日提醒" className="rounded-3xl bg-[var(--surface)]/85 p-5 text-[var(--text)]">
        <h2 className="text-base font-bold">别忘了这 5 个调休上班日</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
          1月31日（周日）、2月14日（周日）、5月8日（周六）、9月26日（周日）、10月9日（周六）。
          这几天落在周末但要上班；想连休的话，请假把它们一起请掉，月历里会标成「请」。
        </p>
        <p className="mt-2 text-sm leading-6 text-[var(--dim)]">
          端午（6月9日）和中秋（9月15日）都在周三、只有单日假：请周一、周二或周四、周五两天，
          就能拼出 5 天连休，是全年性价比最高的拼法之一。
        </p>
      </section>
    </div>
  );
}

/* ---------------- 机票比价页 ---------------- */

interface FlightForm {
  holidayKey: string;
  airline: string;
  flightNo: string;
  fromCity: string;
  fromCode: string;
  toCity: string;
  toCode: string;
  departDate: string;
  departTime: string;
  arriveTime: string;
  price: string;
  cabin: string;
  note: string;
  url: string;
}

function FlightsTab({
  data,
  focusKey,
  setNotice,
  fail,
  invalidate,
}: {
  data: State;
  focusKey: HolidayKey;
  setNotice: (s: string) => void;
  fail: (e: unknown) => void;
  invalidate: () => void;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [sort, setSort] = useState<"price" | "date">("price");
  const [starOnly, setStarOnly] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");

  const focusHoliday = HOLIDAYS.find((h) => h.key === focusKey);
  const blankForm = (): FlightForm => ({
    holidayKey: focusKey,
    airline: "",
    flightNo: "",
    fromCity: data.settings.homeCity,
    fromCode: data.settings.homeCode,
    toCity: "",
    toCode: "",
    departDate: focusHoliday?.start ?? "2027-01-01",
    departTime: "",
    arriveTime: "",
    price: "",
    cabin: "",
    note: "",
    url: "",
  });
  const [form, setForm] = useState<FlightForm>(blankForm);
  const set = (patch: Partial<FlightForm>) => setForm((f) => ({ ...f, ...patch }));

  const saveFlight = useMutation({
    mutationFn: async () => {
      const args = {
        holidayKey: form.holidayKey as HolidayKey | "",
        airline: form.airline.trim(),
        flightNo: form.flightNo.trim().toUpperCase(),
        fromCity: form.fromCity.trim(),
        fromCode: form.fromCode.trim().toUpperCase(),
        toCity: form.toCity.trim(),
        toCode: form.toCode.trim().toUpperCase(),
        departDate: form.departDate,
        departTime: form.departTime,
        arriveTime: form.arriveTime,
        price: Number(form.price),
        cabin: form.cabin.trim(),
        note: form.note.trim(),
        url: form.url.trim(),
      };
      if (editingId != null) return api.updateFlight({ id: editingId, ...args });
      return api.addFlight(args);
    },
    onSuccess: () => {
      setFormOpen(false);
      setEditingId(null);
      setNotice(editingId != null ? "机票已更新" : "机票已收藏");
    },
    onError: fail,
    onSettled: invalidate,
  });

  const deleteFlight = useMutation({
    mutationFn: (id: number) => api.deleteFlight({ id }),
    onSuccess: () => setNotice("已删除这条机票"),
    onError: fail,
    onSettled: invalidate,
  });
  const toggleStar = useMutation({
    mutationFn: (f: Flight) => api.toggleStar({ id: f.id, starred: !f.starred }),
    onError: fail,
    onSettled: invalidate,
  });

  const visible = data.flights
    .filter((f) => filter === "all" || f.holidayKey === filter)
    .filter((f) => !starOnly || f.starred)
    .sort((a, b) =>
      sort === "price"
        ? a.price - b.price || a.departDate.localeCompare(b.departDate)
        : a.departDate.localeCompare(b.departDate) || a.price - b.price,
    );
  const minPrice = visible.length ? Math.min(...visible.map((f) => f.price)) : null;

  const openAdd = () => {
    setEditingId(null);
    setForm(blankForm());
    setFormError("");
    setFormOpen(true);
  };
  const openEdit = (f: Flight) => {
    setEditingId(f.id);
    setForm({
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
      price: String(f.price),
      cabin: f.cabin,
      note: f.note,
      url: f.url,
    });
    setFormError("");
    setFormOpen(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.fromCity.trim()) return setFormError("请填出发城市");
    if (!form.toCity.trim()) return setFormError("请填到达城市");
    if (!form.departDate) return setFormError("请选择出发日期");
    const price = Number(form.price);
    if (form.price.trim() === "" || !Number.isInteger(price) || price < 0)
      return setFormError("请填价格（整数，单位元）");
    if (form.url.trim() && !/^https?:\/\//.test(form.url.trim()))
      return setFormError("链接需以 http:// 或 https:// 开头");
    setFormError("");
    saveFlight.mutate();
  };

  const inputCls =
    "mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-sm text-[var(--text)]";
  const labelCls = "block text-xs font-medium text-[var(--dim)]";

  return (
    <div className="mt-5 space-y-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="text-base font-bold">收藏的机票</h2>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)]"
        >
          <Plus size={16} aria-hidden /> 收藏机票
        </button>
      </div>
      <p className="px-1 text-xs leading-5 text-[var(--on-bg-dim)]">
        在各平台刷到好价先存到这里，横向比完再下单。价格为手动录入，下单前请以平台实时价为准。
      </p>

      <div className="flex flex-wrap gap-2">
        {[{ key: "all", label: "全部" }, ...HOLIDAYS.map((h) => ({ key: h.key, label: h.name })), { key: "", label: "未关联" }].map(
          (c) => (
            <button
              key={c.key || "none"}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                filter === c.key
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-white/10 text-[var(--on-bg)]"
              }`}
            >
              {c.label}
            </button>
          ),
        )}
        <button
          type="button"
          aria-pressed={starOnly}
          onClick={() => setStarOnly((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
            starOnly ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-white/10 text-[var(--on-bg)]"
          }`}
        >
          <Star size={12} aria-hidden /> 只看星标
        </button>
        <button
          type="button"
          onClick={() => setSort((s) => (s === "price" ? "date" : "price"))}
          className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-[var(--on-bg)]"
        >
          按{sort === "price" ? "价格" : "日期"}排序
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={submit}
          aria-label={editingId != null ? "编辑机票" : "收藏机票"}
          className="rounded-3xl bg-[var(--surface)] p-5 text-[var(--text)]"
        >
          <h3 className="text-base font-bold">{editingId != null ? "编辑机票" : "收藏一条机票"}</h3>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className={labelCls}>
              关联假期
              <select
                aria-label="关联假期"
                value={form.holidayKey}
                onChange={(e) => set({ holidayKey: e.target.value })}
                className={inputCls}
              >
                <option value="">不关联</option>
                {HOLIDAYS.map((h) => (
                  <option key={h.key} value={h.key}>
                    {h.name}（{fmtDate(h.start)}起）
                  </option>
                ))}
              </select>
            </label>
            <label className={labelCls}>
              价格（元）*
              <input
                {...FIELDS.addFlight.price}
                aria-label="价格（元）"
                inputMode="numeric"
                value={form.price}
                onChange={(e) => set({ price: e.target.value })}
                placeholder="如 680"
                className={`${inputCls} mono`}
              />
            </label>
            <label className={labelCls}>
              出发城市 *
              <input
                {...FIELDS.addFlight.fromCity}
                aria-label="出发城市"
                value={form.fromCity}
                onChange={(e) => set({ fromCity: e.target.value })}
                placeholder="如：上海"
                className={inputCls}
              />
            </label>
            <label className={labelCls}>
              到达城市 *
              <input
                {...FIELDS.addFlight.toCity}
                aria-label="到达城市"
                value={form.toCity}
                onChange={(e) => set({ toCity: e.target.value })}
                placeholder="如：大理"
                className={inputCls}
              />
            </label>
            <label className={labelCls}>
              出发机场代码
              <input
                {...FIELDS.addFlight.fromCode}
                aria-label="出发机场代码"
                value={form.fromCode}
                onChange={(e) => set({ fromCode: e.target.value.toUpperCase() })}
                placeholder="PVG"
                className={`${inputCls} mono uppercase`}
              />
            </label>
            <label className={labelCls}>
              到达机场代码
              <input
                {...FIELDS.addFlight.toCode}
                aria-label="到达机场代码"
                value={form.toCode}
                onChange={(e) => set({ toCode: e.target.value.toUpperCase() })}
                placeholder="DLU"
                className={`${inputCls} mono uppercase`}
              />
            </label>
            <label className={labelCls}>
              出发日期 *
              <input
                aria-label="出发日期"
                type="date"
                value={form.departDate}
                onChange={(e) => set({ departDate: e.target.value })}
                className={inputCls}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className={labelCls}>
                起飞
                <input
                  aria-label="起飞时刻"
                  type="time"
                  value={form.departTime}
                  onChange={(e) => set({ departTime: e.target.value })}
                  className={`${inputCls} mono`}
                />
              </label>
              <label className={labelCls}>
                到达
                <input
                  aria-label="到达时刻"
                  type="time"
                  value={form.arriveTime}
                  onChange={(e) => set({ arriveTime: e.target.value })}
                  className={`${inputCls} mono`}
                />
              </label>
            </div>
            <label className={labelCls}>
              航司
              <input
                {...FIELDS.addFlight.airline}
                aria-label="航空公司"
                value={form.airline}
                onChange={(e) => set({ airline: e.target.value })}
                placeholder="如：东方航空"
                className={inputCls}
              />
            </label>
            <label className={labelCls}>
              航班号
              <input
                {...FIELDS.addFlight.flightNo}
                aria-label="航班号"
                value={form.flightNo}
                onChange={(e) => set({ flightNo: e.target.value.toUpperCase() })}
                placeholder="如 MU5711"
                className={`${inputCls} mono uppercase`}
              />
            </label>
            <label className={labelCls}>
              舱位
              <input
                {...FIELDS.addFlight.cabin}
                aria-label="舱位"
                value={form.cabin}
                onChange={(e) => set({ cabin: e.target.value })}
                placeholder="如：经济舱"
                className={inputCls}
              />
            </label>
            <label className={labelCls}>
              备注
              <input
                {...FIELDS.addFlight.note}
                aria-label="机票备注"
                value={form.note}
                onChange={(e) => set({ note: e.target.value })}
                placeholder="如：含行李额 / 需中转"
                className={inputCls}
              />
            </label>
            <label className={`${labelCls} col-span-2`}>
              购票链接（可选）
              <input
                {...FIELDS.addFlight.url}
                aria-label="购票链接"
                type="url"
                value={form.url}
                onChange={(e) => set({ url: e.target.value })}
                placeholder="https://…"
                className={inputCls}
              />
            </label>
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-sm font-medium text-[var(--accent)]">
              {formError}
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saveFlight.isPending}
              className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            >
              {saveFlight.isPending ? "保存中…" : editingId != null ? "保存修改" : "收藏"}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingId(null);
              }}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2.5 text-sm"
            >
              取消
            </button>
          </div>
        </form>
      )}

      {visible.length === 0 ? (
        <div className="rounded-3xl bg-[var(--surface)]/85 p-8 text-center text-[var(--text)]">
          <Plane size={32} className="mx-auto rotate-45 text-[var(--dim)]" aria-hidden />
          <p className="mt-3 text-sm font-medium">
            {data.flights.length === 0 ? "还没有收藏机票" : "这个筛选下没有机票"}
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-[var(--dim)]">
            {data.flights.length === 0
              ? "在航司或平台刷到心动的价格，点「收藏机票」存进来，几条放一起比最低价。"
              : "换个假期筛选，或再收藏一条。"}
          </p>
          {data.flights.length === 0 && (
            <button
              type="button"
              onClick={openAdd}
              className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-bold text-[var(--on-accent)]"
            >
              收藏第一条
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((f) => {
            const holiday = HOLIDAYS.find((h) => h.key === f.holidayKey);
            const isMin = minPrice != null && f.price === minPrice && visible.length > 1;
            return (
              <article
                key={f.id}
                className={`rounded-2xl bg-[var(--surface)] p-4 text-[var(--text)] ${
                  isMin ? "ring-2 ring-[var(--go)]" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="mono text-lg font-bold leading-tight">
                      {f.fromCode || f.fromCity}
                      <span className="mx-1.5 text-[var(--accent)]">→</span>
                      {f.toCode || f.toCity}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[var(--dim)]">
                      {f.fromCity} → {f.toCity}
                      {holiday && ` · ${holiday.name}`}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`mono text-xl font-bold ${isMin ? "text-[var(--go)]" : ""}`}>
                      ¥{f.price.toLocaleString()}
                    </p>
                    {isMin ? (
                      <p className="text-[11px] font-bold text-[var(--go)]">当前最低</p>
                    ) : minPrice != null && visible.length > 1 ? (
                      <p className="mono text-[11px] text-[var(--dim)]">
                        比最低 +¥{(f.price - minPrice).toLocaleString()}
                      </p>
                    ) : null}
                  </div>
                </div>
                <p className="mt-2 text-xs leading-5 text-[var(--dim)]">
                  {fmtDateWeek(f.departDate)}
                  {f.departTime && ` ${f.departTime}`}
                  {f.arriveTime && ` → ${f.arriveTime}`}
                  {(f.airline || f.flightNo) && ` · ${[f.airline, f.flightNo].filter(Boolean).join(" ")}`}
                  {f.cabin && ` · ${f.cabin}`}
                  {f.note && ` · ${f.note}`}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-label={f.starred ? "取消星标" : "星标这条机票"}
                    aria-pressed={f.starred}
                    onClick={() => toggleStar.mutate(f)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium ${
                      f.starred
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-alt)] text-[var(--dim)]"
                    }`}
                  >
                    <Star size={13} fill={f.starred ? "currentColor" : "none"} aria-hidden />
                    {f.starred ? "已星标" : "星标"}
                  </button>
                  {f.url && (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-xs font-medium"
                    >
                      去看看 <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(f)}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--dim)]"
                  >
                    <Pencil size={13} aria-hidden /> 编辑
                  </button>
                  {confirmDeleteId === f.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          deleteFlight.mutate(f.id);
                        }}
                        className="rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-xs"
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      aria-label="删除这条机票"
                      onClick={() => setConfirmDeleteId(f.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-xs font-medium text-[var(--dim)]"
                    >
                      <Trash2 size={13} aria-hidden /> 删除
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
