import { escapeHtml } from './escapeHtml';

/** One tooltip line, or a skipped slot (`undefined` / `null` / `false`). */
export type TooltipRow =
  | string
  | readonly [label: string, value?: unknown]
  | undefined
  | null
  | false;

/** Separators and an optional value formatter. */
export type TooltipRowsOptions = {
  /** Between a pair's label and value. Default `': '`. Not escaped. */
  sep?: string;
  /** Between rows. Default `'<br/>'`. Not escaped — this is the row-separator HTML. */
  join?: string;
  /**
   * Formats a pair's value. Default matches template-literal interpolation
   * (`${value}`), including `undefined` → `"undefined"`. Not used for string
   * rows, which are already built. The result is then HTML-escaped.
   */
  fmt?: (value: unknown) => string;
};

/** Same string as a template-literal interpolation of `value`. */
const interpolate = (value: unknown): string => `${value}`;

/**
 * Join tooltip lines into one HTML string.
 *
 * `[label, value]` pairs become `label + sep + fmt(value)`. A bare string is
 * a label-only line. `undefined`, `null` and `false` entries are skipped;
 * empty strings are kept, including rows whose value is `undefined` or `''`.
 *
 * Bare string rows, pair labels, and formatted values are HTML-escaped
 * (`&`, `<`, `>`, `"`, `'`). `sep` and `join` are not, so the default
 * `<br/>` row separator (and a custom `join` that includes it) stays markup.
 * Callers that need raw HTML should use `tooltip.html`, not this helper.
 */
export const tooltipRows = (
  rows: readonly TooltipRow[],
  options?: TooltipRowsOptions | ((value: unknown) => string)
): string => {
  const opts: TooltipRowsOptions =
    typeof options === 'function' ? { fmt: options } : options ?? {};
  const sep = opts.sep ?? ': ';
  const joiner = opts.join ?? '<br/>';
  const fmt = opts.fmt ?? interpolate;
  const lines: string[] = [];
  for (const row of rows) {
    if (row === undefined || row === null || row === false) continue;
    if (typeof row === 'string') {
      lines.push(escapeHtml(row));
      continue;
    }
    lines.push(`${escapeHtml(row[0])}${sep}${escapeHtml(fmt(row[1]))}`);
  }
  return lines.join(joiner);
};
