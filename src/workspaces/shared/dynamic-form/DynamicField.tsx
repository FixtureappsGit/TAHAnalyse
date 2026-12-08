import { useQuery } from "@tanstack/react-query";
import { useFormContext, Controller } from "react-hook-form";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { faqApi } from "@/services/api/clients";
import { FieldDefinition, SelectOption } from "./types";

interface Props {
  field: FieldDefinition;
  /** Name prefix for nested fields, e.g. "settings." */
  namePrefix?: string;
  /** Current form values — used to resolve $fieldName params in options_source */
  watchValues?: Record<string, unknown>;
  /** Disables the field (e.g., when parent section toggle is off) without clearing its value */
  disabled?: boolean;
}

export function DynamicField({ field: rawField, namePrefix = "", watchValues, disabled = false }: Props) {
  const field = rawField.resolveProps && watchValues
    ? { ...rawField, ...rawField.resolveProps(watchValues) }
    : rawField;
  const fullName = `${namePrefix}${field.name}`;
  const isDisabled = !!(disabled || field.disabled);
  const { control } = useFormContext();

  // ── Dynamic options via TanStack Query ───────────────────────────────────
  const dynamicEnabled = !!field.options_source;
  const resolvedParams: Record<string, string> = {};
  let allParamsReady = true;
  if (field.options_source?.params) {
    for (const [k, v] of Object.entries(field.options_source.params)) {
      if (v.startsWith("$")) {
        const watchedVal = String(watchValues?.[v.slice(1)] ?? "");
        resolvedParams[k] = watchedVal;
        if (!watchedVal) allParamsReady = false;
      } else {
        resolvedParams[k] = v;
      }
    }
  }

  const { data: dynamicData, isLoading: dynLoading } = useQuery({
    queryKey: ["dynamic-options", field.options_source?.api, resolvedParams],
    queryFn: async () => {
      const res = await faqApi.get(field.options_source!.api, {
        params: resolvedParams,
      });
      return res.data;
    },
    // Only fire when this field HAS an options_source AND all $params are set
    enabled: dynamicEnabled && allParamsReady,
    staleTime: 5 * 60 * 1000,
  });

  // ── Resolve options from the response ──────────────────────────────────────
  // Response shapes we support:
  //   { exchanges: ["NSE","NFO"] }        → plain string array
  //   { segments: ["SPOT","FUT"] }        → plain string array
  //   { symbols: [{ trading_symbol: ... }] } → object array
  //   { items: [...] }                     → generic
  //   [...]                                → bare array
  const resolvedOptions: SelectOption[] = dynamicEnabled
    ? (() => {
        if (!dynamicData) return [];

        // Find the array in the response body
        let items: unknown[] = [];
        if (Array.isArray(dynamicData)) {
          items = dynamicData;
        } else if (dynamicData.items && Array.isArray(dynamicData.items)) {
          items = dynamicData.items;
        } else {
          // Look for any array property (exchanges, segments, symbols, etc.)
          for (const val of Object.values(dynamicData)) {
            if (Array.isArray(val) && val.length > 0) {
              items = val;
              break;
            }
          }
        }

        const labelKey = field.options_source?.labelKey ?? "__self__";
        const valueKey = field.options_source?.valueKey ?? "__self__";

        return items.map((item) => {
          // Plain string array — use the item itself
          if (typeof item === "string") {
            return { label: item, value: item };
          }
          // Object array — use keys
          const obj = item as Record<string, unknown>;
          if (labelKey === "__self__") {
            return {
              label: String(obj[valueKey] ?? obj.id ?? obj.name ?? ""),
              value: obj[valueKey] ?? obj.id ?? obj.name,
            };
          }
          return {
            label: String(obj[labelKey] ?? obj.name ?? ""),
            value: obj[valueKey] ?? obj.id ?? obj._id,
          };
        });
      })()
    : field.options ?? [];

  // ── group type ────────────────────────────────────────────────────────────
  if (field.type === "group" && field.sub_fields) {
    return (
      <div className={cn("space-y-1", field.className)}>
        <span className="text-sm font-medium text-foreground">{field.label}</span>
        <div className="flex gap-3 flex-wrap">
          {field.sub_fields.map((sub) => (
            <DynamicField
              key={sub.name}
              field={sub}
              namePrefix={`${fullName}.`}
              watchValues={watchValues}
              disabled={isDisabled}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <FormField
      control={control}
      name={fullName}
      render={({ field: rhfField }) => (
        <FormItem
          className={cn(
            field.type === "boolean" && field.variant === "pill"
              ? "space-y-0"
              : "space-y-1 min-w-0",
            field.type === "boolean" && field.variant !== "pill" && "sm:col-span-2",
            field.className,
          )}
        >
          {field.type !== "boolean" && (
            <FormLabel className="text-xs font-medium text-foreground/90">
              {field.label}
              {field.required && (
                <span className="text-destructive ml-0.5">*</span>
              )}
            </FormLabel>
          )}

          <FormControl>
            <>
              {/* ── text ── */}
              {field.type === "text" && (
                <Input
                  {...rhfField}
                  value={String(rhfField.value ?? "")}
                  placeholder={field.placeholder}
                  disabled={isDisabled}
                />
              )}

              {/* ── number ── */}
              {field.type === "number" && (
                <Input
                  {...rhfField}
                  type="number"
                  value={
                    rhfField.value === undefined ||
                    rhfField.value === null ||
                    Number.isNaN(rhfField.value)
                      ? ""
                      : String(rhfField.value)
                  }
                  onChange={(e) =>
                    rhfField.onChange(
                      e.target.value === "" ? "" : e.target.valueAsNumber,
                    )
                  }
                  min={field.min}
                  max={field.max}
                  step={field.step ?? 1}
                  placeholder={field.placeholder}
                  disabled={isDisabled}
                />
              )}

              {/* ── textarea ── */}
              {field.type === "textarea" && (
                <Textarea
                  {...rhfField}
                  value={String(rhfField.value ?? "")}
                  placeholder={field.placeholder}
                  disabled={isDisabled}
                  rows={3}
                />
              )}

              {/* ── boolean (pill or switch) ── */}
              {field.type === "boolean" && field.variant === "pill" && (
                <button
                  type="button"
                  aria-pressed={!!rhfField.value}
                  disabled={isDisabled}
                  onClick={() => rhfField.onChange(!rhfField.value)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer select-none",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                    "disabled:opacity-50 disabled:cursor-not-allowed",
                    !!rhfField.value
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-background text-muted-foreground border-input hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  {field.shortLabel ?? field.label}
                </button>
              )}

              {field.type === "boolean" && field.variant !== "pill" && (
                <div className="flex items-center gap-2.5 pt-0.5">
                  <Switch
                    checked={!!rhfField.value}
                    onCheckedChange={rhfField.onChange}
                    disabled={isDisabled}
                    id={`switch-${fullName}`}
                  />
                  <label
                    htmlFor={`switch-${fullName}`}
                    className={cn(
                      "text-xs font-medium select-none leading-snug",
                      isDisabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                    )}
                  >
                    {field.label}
                  </label>
                </div>
              )}

              {/* ── select ── */}
              {field.type === "select" && (
                <>
                  {dynLoading ? (
                    <Skeleton className="h-9 w-full" />
                  ) : (
                    <Select
                      value={String(rhfField.value ?? "")}
                      onValueChange={rhfField.onChange}
                      disabled={isDisabled || (dynamicEnabled && !allParamsReady)}
                    >
                      <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                        <SelectValue
                          placeholder={
                            dynamicEnabled && !allParamsReady
                              ? `Select ${field.label} (pick above first)`
                              : field.placeholder ?? `Select ${field.label}`
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {(() => {
                          // If the field is disabled and has a value that's not in the
                          // loaded options (e.g. legacy segment name "SPOT"), inject it
                          // as an option so the Select can display the label.
                          const currentVal = String(rhfField.value ?? "");
                          const hasMatch = resolvedOptions.some(
                            (opt) => String(opt.value) === currentVal,
                          );
                          if (isDisabled && currentVal && !hasMatch) {
                            return [
                              { label: currentVal, value: currentVal },
                              ...resolvedOptions,
                            ].map((opt) => (
                              <SelectItem
                                key={String(opt.value)}
                                value={String(opt.value)}
                              >
                                {opt.label}
                              </SelectItem>
                            ));
                          }
                          return resolvedOptions.map((opt) => (
                            <SelectItem
                              key={String(opt.value)}
                              value={String(opt.value)}
                            >
                              {opt.label}
                            </SelectItem>
                          ));
                        })()}
                      </SelectContent>
                    </Select>
                  )}
                </>
              )}

              {/* ── multi-select (comma-separated values in a Select for now) ── */}
              {field.type === "multi-select" && (
                <>
                  {dynLoading ? (
                    <Skeleton className="h-9 w-full" />
                  ) : (
                    <Select
                      value={
                        Array.isArray(rhfField.value)
                          ? (rhfField.value as string[])[0] ?? ""
                          : String(rhfField.value ?? "")
                      }
                      onValueChange={(v) =>
                        rhfField.onChange(
                          Array.isArray(rhfField.value)
                            ? [...(rhfField.value as string[]), v]
                            : [v]
                        )
                      }
                      disabled={isDisabled}
                    >
                      <SelectTrigger className="w-full min-w-0 [&>span]:truncate">
                        <SelectValue
                          placeholder={field.placeholder ?? `Select ${field.label}`}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {resolvedOptions.map((opt) => (
                          <SelectItem
                            key={String(opt.value)}
                            value={String(opt.value)}
                          >
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </>
              )}
            </>
          </FormControl>

          {field.description && (
            <FormDescription className="text-[11px] leading-tight">
              {field.description}
            </FormDescription>
          )}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
