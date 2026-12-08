/**
 * DynamicForm — renders a complete form from a FormSchema.
 *
 * - Auto-generates Zod validation from field definitions (required, min, max)
 * - Integrates React Hook Form (Form provider)
 * - Renders sections via DynamicSection → DynamicField
 * - Exposes onSubmit callback with typed FormValues
 *
 * Usage:
 *   <DynamicForm
 *     schema={mySchema}
 *     defaultValues={existing}
 *     onSubmit={(values) => saveValues(values)}
 *     submitLabel="Save"
 *   />
 */

import { useEffect } from "react";
import { useForm, type UseFormSetValue } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";

import { Form } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";

import { DynamicSection } from "./DynamicSection";
import { FormSchema, FormValues, FieldDefinition } from "./types";

// ── Auto-generate Zod schema from field definitions ───────────────────────────

function buildZodField(field: FieldDefinition): z.ZodTypeAny {
  if (field.type === "boolean") return z.boolean().optional();
  if (field.type === "number") {
    let s = z.coerce.number();
    if (field.min !== undefined) s = s.min(field.min, `Min ${field.min}`);
    if (field.max !== undefined) s = s.max(field.max, `Max ${field.max}`);
    if (field.required) return s;
    return z.preprocess(
      (val) =>
        val === "" ||
        val === null ||
        val === undefined ||
        (typeof val === "number" && Number.isNaN(val))
          ? undefined
          : val,
      s.optional(),
    );
  }
  if (field.type === "multi-select") {
    return z.array(z.string()).optional();
  }
  if (field.type === "group" && field.sub_fields) {
    const subShape: z.ZodRawShape = {};
    for (const sub of field.sub_fields) subShape[sub.name] = buildZodField(sub);
    return z.object(subShape).optional();
  }
  // text / select / textarea / date
  const baseStr = z.string();
  const strSchema = field.required
    ? baseStr.min(1, `${field.label} is required`)
    : baseStr.optional();
  return z.preprocess(
    (val) => (val === undefined || val === null ? "" : String(val)),
    strSchema,
  );
}

function buildZodSchema(schema: FormSchema) {
  const shape: z.ZodRawShape = {};
  const validators: {
    name: string;
    fn: (value: unknown, allValues: FormValues) => string | null;
  }[] = [];
  for (const section of schema.sections) {
    for (const field of section.fields) {
      shape[field.name] = buildZodField(field);
      if (field.customValidate) {
        validators.push({ name: field.name, fn: field.customValidate });
      }
    }
  }
  const obj = z.object(shape);
  if (validators.length === 0) return obj;
  return obj.superRefine((data, ctx) => {
    for (const v of validators) {
      const msg = v.fn(data[v.name], data);
      if (msg) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [v.name],
          message: msg,
        });
      }
    }
  });
}

// ── Build default values from schema ─────────────────────────────────────────

function buildDefaults(schema: FormSchema): FormValues {
  const defaults: FormValues = {};
  for (const section of schema.sections) {
    for (const field of section.fields) {
      if (field.defaultValue !== undefined) {
        defaults[field.name] = field.defaultValue;
      } else if (field.type === "boolean") {
        defaults[field.name] = false;
      } else if (field.type === "multi-select") {
        defaults[field.name] = [];
      } else if (field.type === "number") {
        defaults[field.name] = field.min ?? 0;
      } else {
        defaults[field.name] = "";
      }
    }
  }
  return defaults;
}

// ── Component ─────────────────────────────────────────────────────────────────

interface DynamicFormProps {
  schema: FormSchema;
  defaultValues?: FormValues;
  onSubmit: (values: FormValues) => void | Promise<void>;
  submitLabel?: string;
  isSubmitting?: boolean;
  /** Render submit button externally — don't render one inside the form */
  hideSubmit?: boolean;
  /** Called with the RHF submit handler so parent can trigger submission externally */
  onReady?: (submit: () => void) => void;
  namePrefix?: string;
  /** Optional HTML form id so external buttons (e.g. sticky footer) can submit via form={formId} */
  formId?: string;
  /** Expand all sections by default with zero clicks */
  defaultExpandAll?: boolean;
  /** 'stack' = single vertical column of accordions; 'grid' = responsive 1/2/3-col open cards */
  layout?: "stack" | "grid";
  /** Callback fired on value changes for cross-field synchronization */
  onWatchChange?: (
    values: FormValues,
    setValue: UseFormSetValue<FormValues>,
    changedName?: string,
  ) => void;
}

export function DynamicForm({
  schema,
  defaultValues,
  onSubmit,
  submitLabel = "Save",
  isSubmitting = false,
  hideSubmit = false,
  onReady,
  namePrefix = "",
  formId,
  defaultExpandAll = false,
  layout = "stack",
  onWatchChange,
}: DynamicFormProps) {
  const zodSchema = buildZodSchema(schema);
  const schemaDefaults = buildDefaults(schema);
  const merged = { ...schemaDefaults, ...(defaultValues ?? {}) };

  const form = useForm<FormValues>({
    resolver: zodResolver(zodSchema),
    defaultValues: merged,
  });

  // Reset form when defaultValues change (edit mode)
  useEffect(() => {
    if (defaultValues) {
      form.reset({ ...schemaDefaults, ...defaultValues });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(defaultValues)]);

  // Expose submit handler to parent (for wizard step validation)
  useEffect(() => {
    if (onReady) {
      onReady(form.handleSubmit(onSubmit));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cross-field sync callback (e.g. Exit On synchronization with Target/SL)
  useEffect(() => {
    if (!onWatchChange) return;
    const subscription = form.watch((values, { name }) => {
      onWatchChange(values as FormValues, form.setValue, name);
    });
    return () => subscription.unsubscribe();
  }, [form, onWatchChange]);

  const col1 = schema.sections.filter((s, i) => (s.column ?? ((i % 3) + 1)) === 1);
  const col2 = schema.sections.filter((s, i) => (s.column ?? ((i % 3) + 1)) === 2);
  const col3 = schema.sections.filter((s, i) => (s.column ?? ((i % 3) + 1)) === 3);

  return (
    <Form {...form}>
      <form id={formId} onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        {layout === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start">
            <div className="space-y-3.5 min-w-0">
              {col1.map((section) => (
                <DynamicSection
                  key={section.id}
                  section={section}
                  namePrefix={namePrefix}
                  defaultCollapsed={false}
                  collapsible={false}
                  compact
                />
              ))}
            </div>
            <div className="space-y-3.5 min-w-0">
              {col2.map((section) => (
                <DynamicSection
                  key={section.id}
                  section={section}
                  namePrefix={namePrefix}
                  defaultCollapsed={false}
                  collapsible={false}
                  compact
                />
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 md:col-span-2 xl:col-span-1 gap-3.5 items-start min-w-0">
              {col3.map((section) => (
                <DynamicSection
                  key={section.id}
                  section={section}
                  namePrefix={namePrefix}
                  defaultCollapsed={false}
                  collapsible={false}
                  compact
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {schema.sections.map((section, idx) => (
              <div key={section.id}>
                <DynamicSection
                  section={section}
                  namePrefix={namePrefix}
                  defaultCollapsed={!defaultExpandAll && idx > 0}
                />
              </div>
            ))}
          </div>
        )}

        {!hideSubmit && (
          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {submitLabel}
            </Button>
          </div>
        )}
      </form>
    </Form>
  );
}
