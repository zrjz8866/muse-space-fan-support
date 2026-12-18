import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, bytesToBase64 } from "@hatch/space-sdk/client";
import {
BookOpen, Cake, CalendarDays, Camera, Check, ChevronLeft, ChevronRight,
Clock, Flame, Heart, Home, MapPin, Mic, Pencil, Plus, ShoppingBag,
Sparkles, Trash2, Users, Video, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Data = ApiResponse<typeof api, "getAll">;
type Favorite = Data["favorites"][number];
type EventItem = Data["events"][number];
type Merch = Data["merch"][number];
type DiaryEntry = Data["diary"][number];
type Tab = "home" | "events" | "favorites" | "merch" | "diary";

const KINDS = ["演唱会", "直播", "发售", "见面会", "生日", "其他"] as const;
const MOODS = ["开心", "心动", "期待", "感动", "平静", "想念"] as const;
const SWATCHES = ["#e75480", "#f2994a", "#f2c94c", "#2fae8f", "#3a9ad9", "#8b7fd4", "#e0455a", "#5b8c5a", "#222222", "#ffffff"];

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-sm font-medium text-[var(--dim)] mb-1";

/* ---------- date helpers ---------- */
function toStr(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function todayStr(): string { return toStr(new Date()); }
function parseDate(s: string): Date { return new Date(`${s}T00:00:00`); }
function diffDays(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86400000);
}
function fmtDate(s: string): string {
  const d = parseDate(s);
  const week = ["日", "一", "二", "三", "四", "五", "六"][d.getDay()] ?? "";
  return `${d.getMonth() + 1}月${d.getDate()}日 · 周${week}`;
}
function countdownLabel(days: number): string {
  if (days === 0) return "就是今天";
  if (days === 1) return "明天";
  if (days > 1) return `还有 ${days} 天`;
  if (days === -1) return "昨天";
  return `${-days} 天前`;
}
function nextBirthdayDays(birthday: string): number {
  const today = todayStr();
  const [, m = "01", d = "01"] = birthday.split("-");
  const year = new Date().getFullYear();
  let next = `${year}-${m}-${d}`;
  if (diffDays(today, next) < 0) next = `${year + 1}-${m}-${d}`;
  return diffDays(today, next);
}
function streakOf(dates: Set<string>): number {
  let cursor = new Date();
  if (!dates.has(toStr(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (dates.has(toStr(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/* ---------- shared UI ---------- */
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="关闭" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--bg)] p-5 pb-safe sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-[var(--text)]">{title}</h2>
          <button type="button" aria-label="关闭表单" onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <span className={labelCls}>{label}</span>
      {children}
    </div>
  );
}

function FormFooter({ error, saving, onSave, onDelete, saveLabel = "保存" }: {
  error: string; saving: boolean; onSave: () => void; onDelete?: () => void; saveLabel?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="mt-5">
      {error && <p role="alert" className="mb-3 text-sm text-red-500">{error}</p>}
      <button type="button" onClick={onSave} disabled={saving}
        className="w-full rounded-full bg-[var(--accent)] py-3 text-base font-semibold text-[var(--on-accent)] disabled:opacity-50">
        {saving ? "保存中…" : saveLabel}
      </button>
      {onDelete && (
        confirming ? (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={onDelete}
              className="flex-1 rounded-full bg-red-500 py-2.5 font-semibold text-white">确认删除</button>
            <button type="button" onClick={() => setConfirming(false)}
              className="flex-1 rounded-full bg-[var(--surface-alt)] py-2.5 text-[var(--text)]">再想想</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}
            className="mt-3 flex w-full items-center justify-center gap-1 py-2 text-sm text-red-500">
            <Trash2 size={15} /> 删除
          </button>
        )
      )}
    </div>
  );
}

function Empty({ icon, title, hint, actionLabel, onAction }: {
  icon: ReactNode; title: string; hint: string; actionLabel: string; onAction: () => void;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--accent)]">{icon}</div>
      <p className="font-display text-lg font-bold text-[var(--text)]">{title}</p>
      <p className="mt-1 text-sm text-[var(--dim)]">{hint}</p>
      <button type="button" onClick={onAction}
        className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">
        {actionLabel}
      </button>
    </div>
  );
}

function FavSelect({ favorites, value, onChange, label }: {
  favorites: Favorite[]; value: number | null; onChange: (v: number | null) => void; label: string;
}) {
  if (favorites.length === 0) return null;
  return (
    <Field label={label}>
      <select aria-label={label} className={inputCls} value={value ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
        <option value="">不指定</option>
        {favorites.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
    </Field>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["all"] });
}

/* ---------- forms ---------- */
function FavoriteForm({ initial, onClose }: { initial: Favorite | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [name, setName] = useState(initial?.name ?? "");
  const [birthday, setBirthday] = useState(initial?.birthday ?? "");
  const [color, setColor] = useState(initial?.color ?? "#e75480");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveFavorite({ id: initial?.id ?? null, name, birthday, color, note }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const del = useMutation({
    mutationFn: () => api.deleteFavorite({ id: initial?.id ?? 0 }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请重试"),
  });
  return (
    <div>
      <Field label="名字 *">
        <input aria-label="名字" {...FIELDS.saveFavorite.name} className={inputCls} value={name}
          placeholder="喜欢的人的名字" onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="生日">
        <input aria-label="生日" type="date" className={inputCls} value={birthday}
          onChange={(e) => setBirthday(e.target.value)} />
      </Field>
      <Field label="应援色">
        <div className="flex flex-wrap items-center gap-2">
          {SWATCHES.map((c) => (
            <button key={c} type="button" aria-label={`应援色 ${c}`} onClick={() => setColor(c)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)]"
              style={{ backgroundColor: c }}>
              {color.toLowerCase() === c && <Check size={16} color={c === "#ffffff" || c === "#f2c94c" ? "#333" : "#fff"} />}
            </button>
          ))}
          <label className="flex items-center gap-2 text-sm text-[var(--dim)]">
            自定义
            <input aria-label="自定义应援色" type="color" value={color}
              className="h-9 w-11 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent p-0.5"
              onChange={(e) => setColor(e.target.value)} />
          </label>
        </div>
      </Field>
      <Field label="备注">
        <textarea aria-label="备注" {...FIELDS.saveFavorite.note} className={inputCls} rows={3} value={note}
          placeholder="入坑契机、代表作、应援口号……" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending}
        onSave={() => { if (!name.trim()) { setError("请填写名字"); return; } save.mutate(); }}
        onDelete={initial ? () => del.mutate() : undefined} />
    </div>
  );
}

function EventForm({ initial, favorites, onClose }: {
  initial: EventItem | null; favorites: Favorite[]; onClose: () => void;
}) {
  const invalidate = useInvalidate();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [kind, setKind] = useState<string>(initial?.kind ?? "演唱会");
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [time, setTime] = useState(initial?.time ?? "");
  const [place, setPlace] = useState(initial?.place ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [favoriteId, setFavoriteId] = useState<number | null>(initial?.favoriteId ?? favorites[0]?.id ?? null);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveEvent({
      id: initial?.id ?? null, favoriteId, title,
      kind: kind as (typeof KINDS)[number], date, time, place, note,
    }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const del = useMutation({
    mutationFn: () => api.deleteEvent({ id: initial?.id ?? 0 }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请重试"),
  });
  return (
    <div>
      <Field label="活动名称 *">
        <input aria-label="活动名称" {...FIELDS.saveEvent.title} className={inputCls} value={title}
          placeholder="例如：巡回演唱会上海站" onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="类型">
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${kind === k
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-alt)] text-[var(--text)]"}`}>
              {k}
            </button>
          ))}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="日期 *">
          <input aria-label="日期" type="date" className={inputCls} value={date}
            onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="时间">
          <input aria-label="时间" type="time" className={inputCls} value={time}
            onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="地点 / 平台">
        <input aria-label="地点或平台" {...FIELDS.saveEvent.place} className={inputCls} value={place}
          placeholder="场馆、城市，或直播平台" onChange={(e) => setPlace(e.target.value)} />
      </Field>
      <FavSelect favorites={favorites} value={favoriteId} onChange={setFavoriteId} label="关联喜欢的人" />
      <Field label="备注">
        <textarea aria-label="备注" {...FIELDS.saveEvent.note} className={inputCls} rows={2} value={note}
          placeholder="抢票时间、座位、要带的东西……" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending}
        onSave={() => {
          if (!title.trim()) { setError("请填写活动名称"); return; }
          if (!date) { setError("请选择日期"); return; }
          save.mutate();
        }}
        onDelete={initial ? () => del.mutate() : undefined} />
    </div>
  );
}

async function processPhoto(file: File): Promise<{ dataBase64: string; mimeType: string; preview: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx2d = canvas.getContext("2d");
  if (!ctx2d) throw new Error("图片处理失败");
  ctx2d.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("图片处理失败");
  const buf = new Uint8Array(await blob.arrayBuffer());
  return { dataBase64: bytesToBase64(buf), mimeType: "image/jpeg", preview: URL.createObjectURL(blob) };
}

function MerchForm({ initial, favorites, onClose }: {
  initial: Merch | null; favorites: Favorite[]; onClose: () => void;
}) {
  const invalidate = useInvalidate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initial?.name ?? "");
  const [price, setPrice] = useState(initial?.price != null ? String(initial.price) : "");
  const [acquiredDate, setAcquiredDate] = useState(initial?.acquiredDate ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [favoriteId, setFavoriteId] = useState<number | null>(initial?.favoriteId ?? favorites[0]?.id ?? null);
  const [photo, setPhoto] = useState<{ dataBase64: string; mimeType: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(initial?.photoUrl ?? null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveMerch({
      id: initial?.id ?? null, favoriteId, name,
      price: price.trim() === "" ? null : Number(price),
      acquiredDate, note, photo, removePhoto,
    }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const del = useMutation({
    mutationFn: () => api.deleteMerch({ id: initial?.id ?? 0 }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请重试"),
  });
  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processPhoto(file);
      setPhoto({ dataBase64: processed.dataBase64, mimeType: processed.mimeType });
      setPreview(processed.preview);
      setRemovePhoto(false);
    } catch {
      setError("这张照片读不出来，换一张试试");
    }
  };
  return (
    <div>
      <Field label="照片（可选）">
        <input ref={fileRef} aria-label="选择周边照片" type="file" accept="image/*" className="hidden" onChange={onFile} />
        {preview ? (
          <div className="relative">
            <img src={preview} alt="周边照片预览" className="h-44 w-full rounded-2xl object-cover" />
            <div className="absolute right-2 top-2 flex gap-2">
              <button type="button" onClick={() => fileRef.current?.click()}
                className="rounded-full bg-black/55 px-3 py-1.5 text-sm text-white">换一张</button>
              <button type="button" aria-label="移除照片"
                onClick={() => { setPreview(null); setPhoto(null); setRemovePhoto(true); }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white">
                <X size={15} />
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] py-8 text-[var(--dim)]">
            <Camera size={20} /> 添加照片
          </button>
        )}
      </Field>
      <Field label="名称 *">
        <input aria-label="周边名称" {...FIELDS.saveMerch.name} className={inputCls} value={name}
          placeholder="例如：巡演限定小卡" onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="价格（元）">
          <input aria-label="价格" type="number" inputMode="decimal" min="0" step="0.01"
            className={inputCls} value={price} placeholder="0.00"
            onChange={(e) => setPrice(e.target.value)} />
        </Field>
        <Field label="入手日期">
          <input aria-label="入手日期" type="date" className={inputCls} value={acquiredDate}
            onChange={(e) => setAcquiredDate(e.target.value)} />
        </Field>
      </div>
      <FavSelect favorites={favorites} value={favoriteId} onChange={setFavoriteId} label="关联喜欢的人" />
      <Field label="备注">
        <textarea aria-label="备注" {...FIELDS.saveMerch.note} className={inputCls} rows={2} value={note}
          placeholder="入手渠道、版本、存放位置……" onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending}
        onSave={() => {
          if (!name.trim()) { setError("请填写周边名称"); return; }
          if (price.trim() !== "" && (Number.isNaN(Number(price)) || Number(price) < 0)) {
            setError("价格要填不小于 0 的数字"); return;
          }
          save.mutate();
        }}
        onDelete={initial ? () => del.mutate() : undefined} />
    </div>
  );
}

function DiaryForm({ initial, favorites, onClose }: {
  initial: DiaryEntry | null; favorites: Favorite[]; onClose: () => void;
}) {
  const invalidate = useInvalidate();
  const [date, setDate] = useState(initial?.date ?? todayStr());
  const [mood, setMood] = useState<string>(initial?.mood ?? "开心");
  const [content, setContent] = useState(initial?.content ?? "");
  const [favoriteId, setFavoriteId] = useState<number | null>(initial?.favoriteId ?? favorites[0]?.id ?? null);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveDiary({
      id: initial?.id ?? null, favoriteId, date,
      mood: mood as (typeof MOODS)[number], content,
    }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const del = useMutation({
    mutationFn: () => api.deleteDiary({ id: initial?.id ?? 0 }),
    onSuccess: () => { invalidate(); onClose(); },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请重试"),
  });
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="日期 *">
          <input aria-label="日期" type="date" className={inputCls} value={date}
            onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="mb-3">
          <span className={labelCls}>心情</span>
          <div className="flex flex-wrap gap-1.5">
            {MOODS.map((m) => (
              <button key={m} type="button" aria-pressed={mood === m} onClick={() => setMood(m)}
                className={`rounded-full px-3 py-1.5 text-sm ${mood === m
                  ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                  : "bg-[var(--surface-alt)] text-[var(--text)]"}`}>
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>
      <FavSelect favorites={favorites} value={favoriteId} onChange={setFavoriteId} label="关联喜欢的人" />
      <Field label="今天想记下的 *">
        <textarea aria-label="日记内容" {...FIELDS.saveDiary.content} className={inputCls} rows={6} value={content}
          placeholder="看了什么、听到了什么、为什么开心……" onChange={(e) => setContent(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending} saveLabel="记下来"
        onSave={() => {
          if (!content.trim()) { setError("写点什么吧"); return; }
          if (!date) { setError("请选择日期"); return; }
          save.mutate();
        }}
        onDelete={initial ? () => del.mutate() : undefined} />
    </div>
  );
}

/* ---------- pieces ---------- */
function kindIcon(kind: string) {
  switch (kind) {
    case "演唱会": return <Mic size={15} />;
    case "直播": return <Video size={15} />;
    case "发售": return <ShoppingBag size={15} />;
    case "见面会": return <Users size={15} />;
    case "生日": return <Cake size={15} />;
    default: return <Sparkles size={15} />;
  }
}

function EventRow({ event, favorite, onEdit }: {
  event: EventItem; favorite?: Favorite; onEdit: () => void;
}) {
  const days = diffDays(todayStr(), event.date);
  const past = days < 0;
  return (
    <button type="button" onClick={onEdit} aria-label={`编辑活动 ${event.title}`}
      className={`flex w-full items-stretch gap-3 rounded-2xl bg-[var(--surface)] p-4 text-left shadow-sm ${past ? "opacity-55" : ""}`}>
      <div className="flex w-14 shrink-0 flex-col items-center justify-center rounded-xl py-2"
        style={{ backgroundColor: favorite ? `${favorite.color}22` : "var(--surface-alt)" }}>
        <span className="font-display text-2xl font-bold leading-none text-[var(--text)]">
          {parseDate(event.date).getDate()}
        </span>
        <span className="mt-1 text-xs text-[var(--dim)]">{parseDate(event.date).getMonth() + 1}月</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--dim)]">
            {kindIcon(event.kind)}{event.kind}
          </span>
          {favorite && (
            <span className="flex items-center gap-1 text-xs text-[var(--dim)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: favorite.color }} />
              {favorite.name}
            </span>
          )}
        </div>
        <p className="mt-1 truncate font-medium text-[var(--text)]">{event.title}</p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-[var(--dim)]">
          <span>{fmtDate(event.date)}{event.time ? ` ${event.time}` : ""}</span>
          {event.place && <span className="flex items-center gap-0.5"><MapPin size={13} />{event.place}</span>}
        </p>
        {event.note && <p className="mt-1 line-clamp-2 text-sm text-[var(--dim)]">{event.note}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end justify-center">
        <span className={`font-display text-lg font-bold ${days === 0 ? "text-[var(--accent)]" : "text-[var(--text)]"}`}>
          {past ? "已过" : days === 0 ? "今天" : `${days}天`}
        </span>
        {!past && days > 0 && <span className="text-xs text-[var(--dim)]">后</span>}
      </div>
    </button>
  );
}

function CheckinCalendar({ data }: { data: Data }) {
  const invalidate = useInvalidate();
  const [monthOffset, setMonthOffset] = useState(0);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const checked = useMemo(() => new Set(data.checkins.map((c) => c.date)), [data.checkins]);
  const today = todayStr();
  const streak = streakOf(checked);
  const toggle = useMutation({
    mutationFn: (date: string) => api.toggleCheckin({ date, note: date === today ? note : "" }),
    onSuccess: () => { invalidate(); setNote(""); setError(""); },
    onError: (e) => setError(e instanceof Error ? e.message : "打卡失败，请重试"),
  });

  const base = new Date();
  base.setDate(1);
  base.setMonth(base.getMonth() + monthOffset);
  const year = base.getFullYear();
  const month = base.getMonth();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toStr(new Date(year, month, i + 1))),
  ];
  const todayChecked = checked.has(today);
  const todayNote = data.checkins.find((c) => c.date === today)?.note;

  return (
    <section aria-label="应援打卡" className="rounded-3xl bg-[var(--surface)] p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-[var(--text)]">应援打卡</h2>
        <div className="flex items-center gap-3 text-sm text-[var(--dim)]">
          <span className="flex items-center gap-1">
            <Flame size={16} className="text-[var(--accent)]" />
            连续 <strong className="text-[var(--text)]">{streak}</strong> 天
          </span>
          <span>累计 {data.checkins.length} 天</span>
        </div>
      </div>

      {todayChecked ? (
        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-[var(--text)]">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
            <Check size={14} />
          </span>
          今天已打卡{todayNote ? ` · ${todayNote}` : ""}
        </p>
      ) : (
        <div className="mt-3 flex gap-2">
          <input aria-label="今日打卡备注" {...FIELDS.toggleCheckin.note} className={inputCls} value={note}
            placeholder="今天为 TA 做了什么？（可选）" onChange={(e) => setNote(e.target.value)} />
          <button type="button" onClick={() => toggle.mutate(today)} disabled={toggle.isPending}
            className="shrink-0 rounded-full bg-[var(--accent)] px-5 font-semibold text-[var(--on-accent)] disabled:opacity-50">
            打卡
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-500">{error}</p>}

      <div className="mt-4 flex items-center justify-between">
        <button type="button" aria-label="上个月" onClick={() => setMonthOffset((v) => v - 1)}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]">
          <ChevronLeft size={17} />
        </button>
        <span className="font-medium text-[var(--text)]">{year}年{month + 1}月</span>
        <button type="button" aria-label="下个月" onClick={() => setMonthOffset((v) => Math.min(0, v + 1))}
          disabled={monthOffset >= 0}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)] disabled:opacity-35">
          <ChevronRight size={17} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-xs text-[var(--dim)]">
        {["一", "二", "三", "四", "五", "六", "日"].map((d) => <span key={d} className="py-1">{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((date, i) => {
          if (!date) return <span key={`empty-${i}`} />;
          const isChecked = checked.has(date);
          const isToday = date === today;
          const isFuture = date > today;
          return (
            <button key={date} type="button" disabled={isFuture || toggle.isPending}
              aria-label={`${date}${isChecked ? " 已打卡，点击取消" : " 点击打卡"}`}
              aria-pressed={isChecked}
              onClick={() => toggle.mutate(date)}
              className={`flex aspect-square items-center justify-center rounded-full text-sm transition-colors ${
                isChecked
                  ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]"
                  : isFuture
                    ? "text-[var(--dim)] opacity-35"
                    : "text-[var(--text)] hover:bg-[var(--surface-alt)]"
              } ${isToday && !isChecked ? "ring-2 ring-[var(--accent)]" : ""}`}>
              {parseDate(date).getDate()}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-xs text-[var(--dim)]">点任意一天可以补打卡或取消</p>
    </section>
  );
}

/* ---------- app ---------- */
export function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<
    | { kind: "favorite"; item: Favorite | null }
    | { kind: "event"; item: EventItem | null }
    | { kind: "merch"; item: Merch | null }
    | { kind: "diary"; item: DiaryEntry | null }
    | null
  >(null);
  const query = useQuery({ queryKey: ["all"], queryFn: () => api.getAll({}) });
  const data = query.data;
  const today = todayStr();

  const favById = useMemo(
    () => new Map((data?.favorites ?? []).map((f) => [f.id, f])),
    [data],
  );
  const upcoming = useMemo(
    () => (data?.events ?? []).filter((e) => e.date >= today),
    [data, today],
  );
  const nextEvent = upcoming[0];
  const merchTotal = useMemo(
    () => (data?.merch ?? []).reduce((sum, m) => sum + (m.price ?? 0), 0),
    [data],
  );

  const tabs: { key: Tab; label: string; icon: ReactNode }[] = [
    { key: "home", label: "首页", icon: <Home size={20} /> },
    { key: "favorites", label: "档案", icon: <Heart size={20} /> },
    { key: "events", label: "日程", icon: <CalendarDays size={20} /> },
    { key: "merch", label: "周边", icon: <ShoppingBag size={20} /> },
    { key: "diary", label: "日记", icon: <BookOpen size={20} /> },
  ];

  const addAction = () => {
    if (tab === "favorites") setSheet({ kind: "favorite", item: null });
    else if (tab === "events") setSheet({ kind: "event", item: null });
    else if (tab === "merch") setSheet({ kind: "merch", item: null });
    else if (tab === "diary") setSheet({ kind: "diary", item: null });
    else setSheet({ kind: "event", item: null });
  };
  const addLabel = tab === "favorites" ? "添加喜欢的人"
    : tab === "merch" ? "添加周边"
    : tab === "diary" ? "写日记" : "添加活动";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        {query.isPending && <p className="py-16 text-center text-[var(--dim)]">翻开手帐中…</p>}
        {query.error && (
          <div className="py-16 text-center">
            <p className="text-[var(--dim)]">手帐没打开，检查一下网络再试。</p>
            <button type="button" onClick={() => query.refetch()}
              className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">
              重新打开
            </button>
          </div>
        )}

        {data && tab === "home" && (
          <div className="space-y-5">
            {/* countdown ticket */}
            {nextEvent ? (
              <button type="button" aria-label={`查看活动 ${nextEvent.title}`}
                onClick={() => setSheet({ kind: "event", item: nextEvent })}
                className="block w-full overflow-hidden rounded-3xl text-left shadow-sm"
                style={{
                  background: `linear-gradient(135deg, ${favById.get(nextEvent.favoriteId ?? -1)?.color ?? "#e75480"}, ${favById.get(nextEvent.favoriteId ?? -1)?.color ?? "#e75480"}bb)`,
                }}>
                <div className="flex items-stretch text-white">
                  <div className="min-w-0 flex-1 p-5">
                    <p className="flex items-center gap-1.5 text-sm opacity-90">
                      {kindIcon(nextEvent.kind)} 下一场 · {nextEvent.kind}
                      {nextEvent.favoriteId != null && favById.get(nextEvent.favoriteId)
                        ? ` · ${favById.get(nextEvent.favoriteId)?.name}` : ""}
                    </p>
                    <p className="font-display mt-2 truncate text-2xl font-bold">{nextEvent.title}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-sm opacity-90">
                      <span className="flex items-center gap-1"><Clock size={14} />{fmtDate(nextEvent.date)}{nextEvent.time ? ` ${nextEvent.time}` : ""}</span>
                      {nextEvent.place && <span className="flex items-center gap-1"><MapPin size={14} />{nextEvent.place}</span>}
                    </p>
                  </div>
                  <div className="flex w-28 shrink-0 flex-col items-center justify-center border-l border-dashed border-white/50 px-2 py-5">
                    <span className="font-display text-5xl font-bold leading-none">
                      {diffDays(today, nextEvent.date)}
                    </span>
                    <span className="mt-1 text-sm opacity-90">
                      {diffDays(today, nextEvent.date) === 0 ? "就是今天" : "天后见"}
                    </span>
                  </div>
                </div>
              </button>
            ) : (
              <div className="rounded-3xl bg-[var(--surface)] p-6 shadow-sm">
                <p className="font-display text-2xl font-bold">把喜欢，记成一本手帐</p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  先添加喜欢的人，再把演唱会、直播、发售日记进日程，这里会变成一张倒计时票根。
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSheet({ kind: "favorite", item: null })}
                    className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-semibold text-[var(--on-accent)]">
                    添加喜欢的人
                  </button>
                  <button type="button" onClick={() => setSheet({ kind: "event", item: null })}
                    className="rounded-full bg-[var(--surface-alt)] px-5 py-2.5 font-medium text-[var(--text)]">
                    添加活动
                  </button>
                </div>
              </div>
            )}

            <CheckinCalendar data={data} />

            {data.favorites.some((f) => f.birthday && nextBirthdayDays(f.birthday) <= 60) && (
              <section aria-label="生日倒计时">
                <h2 className="font-display mb-3 text-lg font-bold">生日快到了</h2>
                <div className="space-y-2">
                  {data.favorites
                    .filter((f) => f.birthday && nextBirthdayDays(f.birthday) <= 60)
                    .sort((a, b) => nextBirthdayDays(a.birthday ?? "") - nextBirthdayDays(b.birthday ?? ""))
                    .map((f) => (
                      <div key={f.id} className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-4 shadow-sm">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ backgroundColor: f.color }}>
                          <Cake size={18} />
                        </span>
                        <div className="flex-1">
                          <p className="font-medium">{f.name} 的生日</p>
                          <p className="text-sm text-[var(--dim)]">{f.birthday ? fmtDate(`${new Date().getFullYear()}-${f.birthday.slice(5)}`) : ""}</p>
                        </div>
                        <span className="font-display text-lg font-bold text-[var(--accent)]">
                          {countdownLabel(nextBirthdayDays(f.birthday ?? today))}
                        </span>
                      </div>
                    ))}
                </div>
              </section>
            )}

            {upcoming.length > 1 && (
              <section aria-label="接下来的活动">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">接下来</h2>
                  <button type="button" onClick={() => setTab("events")} className="text-sm text-[var(--accent)]">
                    全部日程
                  </button>
                </div>
                <div className="space-y-2">
                  {upcoming.slice(1, 4).map((e) => (
                    <EventRow key={e.id} event={e}
                      favorite={e.favoriteId != null ? favById.get(e.favoriteId) : undefined}
                      onEdit={() => setSheet({ kind: "event", item: e })} />
                  ))}
                </div>
              </section>
            )}

            {data.diary.length > 0 && (
              <section aria-label="最近日记">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">最近的心情</h2>
                  <button type="button" onClick={() => setTab("diary")} className="text-sm text-[var(--accent)]">
                    全部日记
                  </button>
                </div>
                {data.diary.slice(0, 1).map((d) => (
                  <button key={d.id} type="button" aria-label="查看最近日记"
                    onClick={() => setSheet({ kind: "diary", item: d })}
                    className="w-full rounded-2xl bg-[var(--surface)] p-4 text-left shadow-sm">
                    <p className="text-sm text-[var(--dim)]">{fmtDate(d.date)} · {d.mood}</p>
                    <p className="mt-1 line-clamp-3 leading-relaxed">{d.content}</p>
                  </button>
                ))}
              </section>
            )}
          </div>
        )}

        {data && tab === "favorites" && (
          <div>
            <h2 className="font-display mb-1 text-2xl font-bold">喜欢的人</h2>
            <p className="mb-4 text-sm text-[var(--dim)]">可以添加多位，每位都有自己的应援色。</p>
            {data.favorites.length === 0 ? (
              <Empty icon={<Heart size={22} />} title="还没有档案"
                hint="把喜欢的人记进来，生日和应援色都收好。"
                actionLabel="添加喜欢的人" onAction={() => setSheet({ kind: "favorite", item: null })} />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.favorites.map((f) => {
                  const evCount = data.events.filter((e) => e.favoriteId === f.id && e.date >= today).length;
                  const merchCount = data.merch.filter((m) => m.favoriteId === f.id).length;
                  return (
                    <button key={f.id} type="button" aria-label={`编辑档案 ${f.name}`}
                      onClick={() => setSheet({ kind: "favorite", item: f })}
                      className="overflow-hidden rounded-3xl bg-[var(--surface)] text-left shadow-sm">
                      <div className="h-2.5" style={{ backgroundColor: f.color }} />
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-display text-2xl font-bold">{f.name}</p>
                          <Pencil size={16} className="mt-1.5 shrink-0 text-[var(--dim)]" />
                        </div>
                        <div className="mt-2 space-y-1 text-sm text-[var(--dim)]">
                          {f.birthday && (
                            <p className="flex items-center gap-1.5">
                              <Cake size={14} />
                              {f.birthday.slice(5).replace("-", "月")}日 · 生日{countdownLabel(nextBirthdayDays(f.birthday))}
                            </p>
                          )}
                          <p className="flex items-center gap-1.5">
                            <span className="h-3 w-3 rounded-full border border-[var(--border)]" style={{ backgroundColor: f.color }} />
                            应援色 {f.color.toUpperCase()}
                          </p>
                          <p>待参加活动 {evCount} 个 · 周边 {merchCount} 件</p>
                        </div>
                        {f.note && <p className="mt-3 line-clamp-3 text-sm leading-relaxed">{f.note}</p>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {data && tab === "events" && (
          <div>
            <h2 className="font-display mb-1 text-2xl font-bold">活动日程</h2>
            <p className="mb-4 text-sm text-[var(--dim)]">演唱会、直播、发售……都记在这里，倒计时不会错过。</p>
            {data.events.length === 0 ? (
              <Empty icon={<CalendarDays size={22} />} title="还没有活动"
                hint="下一场见面是什么时候？记下来开始倒计时。"
                actionLabel="添加活动" onAction={() => setSheet({ kind: "event", item: null })} />
            ) : (
              <div className="space-y-5">
                {upcoming.length > 0 && (
                  <section aria-label="即将到来">
                    <h3 className="mb-2 text-sm font-semibold text-[var(--dim)]">即将到来 · {upcoming.length}</h3>
                    <div className="space-y-2">
                      {upcoming.map((e) => (
                        <EventRow key={e.id} event={e}
                          favorite={e.favoriteId != null ? favById.get(e.favoriteId) : undefined}
                          onEdit={() => setSheet({ kind: "event", item: e })} />
                      ))}
                    </div>
                  </section>
                )}
                {data.events.some((e) => e.date < today) && (
                  <section aria-label="已经历">
                    <h3 className="mb-2 text-sm font-semibold text-[var(--dim)]">已经历</h3>
                    <div className="space-y-2">
                      {data.events.filter((e) => e.date < today).slice().reverse().map((e) => (
                        <EventRow key={e.id} event={e}
                          favorite={e.favoriteId != null ? favById.get(e.favoriteId) : undefined}
                          onEdit={() => setSheet({ kind: "event", item: e })} />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        {data && tab === "merch" && (
          <div>
            <h2 className="font-display mb-1 text-2xl font-bold">周边收藏</h2>
            <p className="mb-4 text-sm text-[var(--dim)]">
              {data.merch.length === 0
                ? "小卡、立牌、应援棒……入手的都收进清单。"
                : `共 ${data.merch.length} 件${merchTotal > 0 ? ` · 累计 ¥${merchTotal.toFixed(2).replace(/\.00$/, "")}` : ""}`}
            </p>
            {data.merch.length === 0 ? (
              <Empty icon={<ShoppingBag size={22} />} title="收藏清单是空的"
                hint="记录名称、价格和入手日期，还可以拍张照片。"
                actionLabel="添加周边" onAction={() => setSheet({ kind: "merch", item: null })} />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {data.merch.map((m) => {
                  const fav = m.favoriteId != null ? favById.get(m.favoriteId) : undefined;
                  return (
                    <button key={m.id} type="button" aria-label={`编辑周边 ${m.name}`}
                      onClick={() => setSheet({ kind: "merch", item: m })}
                      className="overflow-hidden rounded-3xl bg-[var(--surface)] text-left shadow-sm">
                      {m.photoUrl ? (
                        <img src={m.photoUrl} alt={m.name} className="aspect-square w-full object-cover" />
                      ) : (
                        <div className="flex aspect-square w-full items-center justify-center"
                          style={{ backgroundColor: fav ? `${fav.color}26` : "var(--surface-alt)" }}>
                          <ShoppingBag size={34} style={{ color: fav?.color ?? "var(--accent)" }} />
                        </div>
                      )}
                      <div className="p-3.5">
                        <p className="line-clamp-2 font-medium leading-snug">{m.name}</p>
                        <p className="mt-1 text-sm text-[var(--dim)]">
                          {m.price != null ? `¥${m.price}` : "价格未记"}
                          {m.acquiredDate ? ` · ${m.acquiredDate}` : ""}
                        </p>
                        {fav && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-[var(--dim)]">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: fav.color }} />
                            {fav.name}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {data && tab === "diary" && (
          <div>
            <h2 className="font-display mb-1 text-2xl font-bold">心情日记</h2>
            <p className="mb-4 text-sm text-[var(--dim)]">因为喜欢而开心的日子，一天都不要忘。</p>
            {data.diary.length === 0 ? (
              <Empty icon={<BookOpen size={22} />} title="还没有日记"
                hint="写下今天的心动瞬间，以后翻起来还会笑。"
                actionLabel="写第一篇" onAction={() => setSheet({ kind: "diary", item: null })} />
            ) : (
              <div className="space-y-3">
                {data.diary.map((d) => {
                  const fav = d.favoriteId != null ? favById.get(d.favoriteId) : undefined;
                  return (
                    <button key={d.id} type="button" aria-label={`编辑 ${d.date} 的日记`}
                      onClick={() => setSheet({ kind: "diary", item: d })}
                      className="w-full rounded-3xl bg-[var(--surface)] p-5 text-left shadow-sm">
                      <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--dim)]">
                        <span className="font-display text-base font-bold text-[var(--text)]">{fmtDate(d.date)}</span>
                        <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-xs text-[var(--accent)]">{d.mood}</span>
                        {fav && (
                          <span className="flex items-center gap-1 text-xs">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: fav.color }} />
                            {fav.name}
                          </span>
                        )}
                      </div>
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed">{d.content}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* add button + tab bar */}
      <div className="fixed inset-x-0 bottom-0 z-40">
        <div className="mx-auto flex w-full max-w-3xl items-end justify-end px-4 pb-2">
          <button type="button" onClick={addAction} aria-label={addLabel}
            className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-3 font-semibold text-[var(--on-accent)] shadow-lg">
            <Plus size={19} /> {addLabel}
          </button>
        </div>
        <nav aria-label="手帐分页" className="border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
          <div className="mx-auto grid w-full max-w-3xl grid-cols-5">
            {tabs.map((t) => (
              <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}
                className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${
                  tab === t.key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      {sheet?.kind === "favorite" && data && (
        <Sheet title={sheet.item ? "编辑档案" : "添加喜欢的人"} onClose={() => setSheet(null)}>
          <FavoriteForm initial={sheet.item} onClose={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.kind === "event" && data && (
        <Sheet title={sheet.item ? "编辑活动" : "添加活动"} onClose={() => setSheet(null)}>
          <EventForm initial={sheet.item} favorites={data.favorites} onClose={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.kind === "merch" && data && (
        <Sheet title={sheet.item ? "编辑周边" : "添加周边"} onClose={() => setSheet(null)}>
          <MerchForm initial={sheet.item} favorites={data.favorites} onClose={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet?.kind === "diary" && data && (
        <Sheet title={sheet.item ? "编辑日记" : "写日记"} onClose={() => setSheet(null)}>
          <DiaryForm initial={sheet.item} favorites={data.favorites} onClose={() => setSheet(null)} />
        </Sheet>
      )}
    </div>
  );
}
