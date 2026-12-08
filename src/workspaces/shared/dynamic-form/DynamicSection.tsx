import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { ChevronDown } from "lucide-react";
import { FormField } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { DynamicField } from "./DynamicField";
import { SectionDefinition, FormValues } from "./types";
import { cn } from "@/lib/utils";

interface Props {
  section: SectionDefinition;
  namePrefix?: string;
  /** Whether this section is collapsed by default */
  defaultCollapsed?: boolean;
  /** Whether this section can be collapsed (false = always expanded card) */
  collapsible?: boolean;
  /** Use denser spacing for multi-column single-view forms */
  compact?: boolean;
}

export function DynamicSection({
  section,
  namePrefix = "",
  defaultCollapsed = false,
  collapsible = true,
  compact = false,
}: Props) {
  const { watch, control } = useFormContext();
  const watchValues = watch() as FormValues;
  const [collapsed, setCollapsed] = useState(collapsible ? defaultCollapsed : false);

  // ── Visibility condition ──────────────────────────────────────────────────
  if (section.visible_when) {
    const { field, equals } = section.visible_when;
    if (watchValues[field] !== equals) {
      return null;
    }
  }

  // ── Elevated header toggle (for Target, SL, TSL, Re-enter, etc.) ──────────
  const headerToggleDef = section.toggleField
    ? section.fields.find((f) => f.name === section.toggleField)
    : undefined;
  const headerToggleFullName = headerToggleDef ? `${namePrefix}${headerToggleDef.name}` : "";
  const isToggleActive = headerToggleDef ? !!watchValues[headerToggleDef.name] : true;
  const isToggleDisabled = !!(
    headerToggleDef?.disabled ||
    (section.resolveToggleDisabled && section.resolveToggleDisabled(watchValues))
  );
  const showActiveBadge = headerToggleDef
    ? isToggleActive
    : section.resolveActiveBadge
      ? section.resolveActiveBadge(watchValues)
      : false;
  const hasBadge = !!headerToggleDef || !!section.resolveActiveBadge;

  const bodyFields = headerToggleDef
    ? section.fields.filter((f) => f.name !== headerToggleDef.name)
    : section.fields;

  const isExpanded = !collapsible || !collapsed;

  const sectionBodyDisabled = !!headerToggleDef && (!isToggleActive || isToggleDisabled);

  return (
    <div
      className={cn(
        "rounded-lg border bg-card transition-colors",
        hasBadge && showActiveBadge && "border-primary/40",
      )}
    >
      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div
        className={cn(
          "flex items-center justify-between gap-2 w-full px-3.5 py-2",
          isExpanded && "border-b bg-muted/25",
          collapsible && "hover:bg-muted/50 transition-colors",
        )}
      >
        {collapsible ? (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="flex items-center gap-2 flex-1 min-w-0 text-left py-0.5"
          >
            <ChevronDown
              className={cn(
                "h-4 w-4 shrink-0 text-muted-foreground transition-transform",
                collapsed && "-rotate-90",
              )}
            />
            <span className="text-sm font-semibold text-foreground truncate">
              {section.title}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wide text-foreground">
              {section.title}
            </span>
            {hasBadge && (
              <span
                className={cn(
                  "text-[10px] font-medium px-1.5 py-0.5 rounded",
                  showActiveBadge
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {showActiveBadge ? "ON" : "OFF"}
              </span>
            )}
          </div>
        )}

        {headerToggleDef && (
          <FormField
            control={control}
            name={headerToggleFullName}
            render={({ field: rhfField }) => (
              <div className="flex items-center shrink-0">
                <Switch
                  checked={!!rhfField.value}
                  onCheckedChange={rhfField.onChange}
                  disabled={isToggleDisabled}
                  id={`switch-${headerToggleFullName}`}
                  aria-label={headerToggleDef.label}
                />
              </div>
            )}
          />
        )}
      </div>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      {isExpanded && (
        <div
          className={cn(
            compact ? "p-3 space-y-2.5" : "px-4 pb-4 pt-3 space-y-4",
            headerToggleDef && !isToggleActive && "opacity-60 transition-opacity",
          )}
        >
          {section.description && (
            <p className="text-xs text-muted-foreground">{section.description}</p>
          )}
          {section.layout === "pills" ? (
            <div className="flex flex-wrap gap-1.5">
              {bodyFields.map((field) => (
                <DynamicField
                  key={field.name}
                  field={field}
                  namePrefix={namePrefix}
                  watchValues={watchValues}
                  disabled={sectionBodyDisabled}
                />
              ))}
            </div>
          ) : (
            <div
              className={cn(
                "grid grid-cols-1 sm:grid-cols-2",
                compact ? "gap-2.5" : "gap-4",
              )}
            >
              {bodyFields.map((field) => (
                <DynamicField
                  key={field.name}
                  field={field}
                  namePrefix={namePrefix}
                  watchValues={watchValues}
                  disabled={sectionBodyDisabled}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
