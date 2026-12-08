import { CatalogRecipe, ChartMeta, ChartWrapper, DecisionBranch, isNamedChartType } from './types';

const WRAPPER_REMOVAL = 'Will be removed in 0.4.0.';

/** Stable heading id for generated markdown (component names stay unpunctuated). */
const catalogAnchor = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const listWrapperNames = (names: string[]): string => {
  const ticks = names.map((name) => `\`${name}\``);
  if (ticks.length <= 2) return ticks.join(' and ');
  return `${ticks.slice(0, -1).join(', ')}, and ${ticks[ticks.length - 1]}`;
};

/** How a wrapper component maps onto its chart, e.g. `<BoxPlot orientation="horizontal">`. */
const wrapperConfig = (chart: ChartMeta, wrapper: ChartWrapper): string => {
  if (wrapper.deprecated) {
    return `Deprecated. ${wrapper.deprecated}. ${WRAPPER_REMOVAL}`;
  }
  return `Wrapper component: same as \`<${chart.name} ${wrapper.pins}>\`${
    wrapper.variant ? ` (${wrapper.variant})` : ''
  }`;
};

/** Prefer-the-unified-chart line, plus deprecation or stability guidance. */
const wrapperGuidance = (chart: ChartMeta, wrappers: ChartWrapper[]): string => {
  const deprecated = wrappers.filter((wrapper) => wrapper.deprecated);
  const stable = wrappers.filter((wrapper) => !wrapper.deprecated);
  // Keep the historical wording when nothing is deprecated, so generated
  // AGENTS.md and JSDoc stay unchanged for charts whose wrappers are stable.
  if (!deprecated.length) {
    return `Prefer \`<${chart.name}>\` with the prop set in new code; the wrappers remain a stable public API.`;
  }
  const parts = [`Prefer \`<${chart.name}>\` with the prop set in new code.`];
  parts.push(
    `${listWrapperNames(deprecated.map((wrapper) => wrapper.name))} ${
      deprecated.length === 1 ? 'is' : 'are'
    } deprecated and will be removed in 0.4.0.`,
  );
  if (stable.length) {
    parts.push(
      `${listWrapperNames(stable.map((wrapper) => wrapper.name))} remain a stable public API.`,
    );
  }
  return parts.join(' ');
};

/**
 * Projects the catalog into the two generated artefacts: `AGENTS.md` at the repo
 * root and the published `catalog.json`. Both are written by
 * `catalog.generated.test.ts`, which also fails if they drift from the source
 * metadata — so these functions must stay deterministic.
 */

const GENERATED_NOTICE =
  '<!-- Generated from src/components/**/meta.ts. Do not edit by hand — run `yarn docs` to regenerate. -->';

const cardinality = (c?: {
  min?: number;
  ideal?: [number, number];
  max?: number;
  note?: string;
}): string => {
  if (!c) return '';
  const parts: string[] = [];
  if (c.ideal) parts.push(`ideal ${c.ideal[0]}–${c.ideal[1]}`);
  if (c.min !== undefined) parts.push(`min ${c.min}`);
  if (c.max !== undefined) parts.push(`max ${c.max}`);
  const range = parts.join(', ');
  return c.note ? `${range} — ${c.note}` : range;
};

/** The full agent-facing guide: routing table first, per-chart detail after. */
export const renderAgentsMarkdown = (
  catalog: ChartMeta[],
  decisionTree: DecisionBranch[],
  globalRules: string[],
  recipes: CatalogRecipe[] = [],
): string => {
  const lines: string[] = [];

  lines.push('# Choosing a chart in @headless-charts/react');
  lines.push('');
  lines.push(GENERATED_NOTICE);
  lines.push('');
  lines.push(
    'This file exists so that picking a chart is a lookup, not a guess. Start from the question the data is being used to answer, narrow with the decision table, then read that chart’s entry for its data shape and its limits.',
  );
  lines.push('');
  lines.push(
    'The same information is available programmatically: `import { chartCatalog, catalogRecipes, decisionTree } from "@headless-charts/react"`, or read `catalog.json` from the package root.',
  );
  lines.push('');

  lines.push('## Rules that apply to every chart');
  lines.push('');
  globalRules.forEach((rule) => lines.push(`- ${rule}`));
  lines.push('');

  lines.push('## If a chart type was named');
  lines.push('');
  lines.push(
    'Requests usually name a chart type ("a waterfall chart", "a streamgraph") rather than a component. Several of these are a base component plus a prop, not a component of their own — look the name up here before reaching for the decision table.',
  );
  lines.push('');
  lines.push('| Asked for | Render | Configuration |');
  lines.push('| --- | --- | --- |');

  const rows: { asked: string; render: string; config: string }[] = [];

  catalog.forEach((chart) => {
    rows.push({
      asked: [chart.name, ...chart.aliases].join(', '),
      render: `[\`${chart.name}\`](#${chart.name.toLowerCase()})`,
      config: 'Base component, no extra configuration',
    });
    (chart.variants ?? []).filter(isNamedChartType).forEach((variant) => {
      rows.push({
        asked: [variant.name, ...variant.aliases].join(', '),
        render: `[\`${chart.name}\`](#${chart.name.toLowerCase()})`,
        config: variant.how,
      });
    });
    (chart.wrappers ?? []).forEach((wrapper) => {
      rows.push({
        asked: wrapper.name,
        render: `[\`${chart.name}\`](#${chart.name.toLowerCase()})`,
        config: wrapperConfig(chart, wrapper),
      });
    });
  });

  recipes.forEach((recipe) => {
    rows.push({
      asked: [recipe.name, ...recipe.aliases].join(', '),
      render: `[composition](#${catalogAnchor(recipe.name)})`,
      config: recipe.summary,
    });
  });

  rows
    .sort((a, b) => a.asked.localeCompare(b.asked))
    .forEach((row) => lines.push(`| ${row.asked} | ${row.render} | ${row.config} |`));
  lines.push('');
  lines.push(
    "Also being removed in 0.4.0: `TooltipObjectType`, `useTooltip`'s `tooltipDiv` return, and BoxPlot `y.min` / `y.max` (vertical, replaced by `y.start` / `y.end`) and `x.min` / `x.max` (horizontal, replaced by `x.start` / `x.end`).",
  );
  lines.push('');

  if (recipes.length) {
    lines.push('## Recipes');
    lines.push('');
    lines.push(
      'These are composition snippets, not a component of their own. Import `ChartFrame`, `Axis`, and the `Marks` you use from `@headless-charts/react`, then copy the example.',
    );
    lines.push('');
    recipes.forEach((recipe) => {
      // Explicit id so links stay stable when GitHub's heading slug differs
      // (e.g. "Bars + line" slugs as bars--line, catalogAnchor is bars-line).
      lines.push(`<a id="${catalogAnchor(recipe.name)}"></a>`);
      lines.push(`### ${recipe.name}`);
      lines.push('');
      lines.push(recipe.summary);
      lines.push('');
      lines.push(`**Also called:** ${recipe.aliases.join(', ')}`);
      lines.push('');
      lines.push('```tsx');
      lines.push(recipe.example);
      lines.push('```');
      lines.push('');
    });
  }

  lines.push('## Decision table');
  lines.push('');
  lines.push('Find the question being asked, then pick among the candidates.');
  lines.push('');
  decisionTree.forEach((branch) => {
    lines.push(`### ${branch.question}`);
    lines.push('');
    lines.push('| Chart | Choose it when |');
    lines.push('| --- | --- |');
    branch.options.forEach((option) => {
      lines.push(`| [\`${option.name}\`](#${option.name.toLowerCase()}) | ${option.when} |`);
    });
    lines.push('');
  });

  lines.push('## Chart reference');
  lines.push('');

  catalog.forEach((chart) => {
    lines.push(`### ${chart.name}`);
    lines.push('');
    lines.push(chart.summary);
    lines.push('');
    lines.push(
      `**Category:** \`${chart.category}\` · **Answers:** ${chart.intents
        .map((i) => `\`${i}\``)
        .join(', ')} · **Storybook:** ${chart.storybook}`,
    );
    lines.push('');
    if (chart.aliases.length) {
      lines.push(`**Also called:** ${chart.aliases.join(', ')}`);
      lines.push('');
    }
    if (chart.wrappers?.length) {
      lines.push('**Wrapper components** (exported; same chart with props pinned)');
      lines.push('');
      chart.wrappers.forEach((wrapper) => {
        const deprecated = wrapper.deprecated
          ? ` — **deprecated.** ${WRAPPER_REMOVAL}`
          : '';
        const note = wrapper.note
          ? `${deprecated ? ' ' : '. '}${wrapper.note}`
          : '';
        lines.push(
          `- \`${wrapper.name}\` — \`<${chart.name} ${wrapper.pins}>\`${
            wrapper.variant ? ` (${wrapper.variant})` : ''
          }${deprecated}${note}`,
        );
      });
      lines.push('');
      lines.push(wrapperGuidance(chart, chart.wrappers));
      lines.push('');
    }

    lines.push('**Use when**');
    lines.push('');
    chart.useWhen.forEach((item) => lines.push(`- ${item}`));
    lines.push('');

    lines.push('**Do not use when**');
    lines.push('');
    chart.avoidWhen.forEach((item) => lines.push(`- ${item}`));
    lines.push('');

    lines.push('**Data**');
    lines.push('');
    const form = Array.isArray(chart.data.form)
      ? chart.data.form.join(', ')
      : chart.data.form;
    lines.push(`- \`data\` shape: ${form}`);
    if (chart.data.seriesCount) {
      lines.push(`- Series: ${cardinality(chart.data.seriesCount)}`);
    }
    if (chart.data.rowCount) {
      lines.push(`- Rows: ${cardinality(chart.data.rowCount)}`);
    }
    lines.push('');
    lines.push('| Prop | Role | Required | Notes |');
    lines.push('| --- | --- | --- | --- |');
    chart.data.encodings.forEach((encoding) => {
      lines.push(
        `| \`${encoding.prop}\` | ${encoding.role} | ${
          encoding.required ? 'yes' : 'no'
        } | ${encoding.description} |`,
      );
    });
    lines.push('');

    lines.push(
      `**Required props:** ${chart.requiredProps.map((p) => `\`${p}\``).join(', ')}`,
    );
    lines.push('');

    lines.push('```tsx');
    lines.push(chart.example);
    lines.push('```');
    lines.push('');

    const namedTypes = (chart.variants ?? []).filter(isNamedChartType);
    const options = (chart.variants ?? []).filter(
      (variant) => !isNamedChartType(variant),
    );

    namedTypes.forEach((variant) => {
      lines.push(`#### ${variant.name} (${chart.name})`);
      lines.push('');
      lines.push(variant.summary);
      lines.push('');
      lines.push(`**Also called:** ${variant.aliases.join(', ')}`);
      lines.push('');
      lines.push(`**Configuration:** ${variant.how}`);
      lines.push('');
      lines.push('**Use when**');
      lines.push('');
      variant.useWhen.forEach((item) => lines.push(`- ${item}`));
      lines.push('');
      if (variant.avoidWhen?.length) {
        lines.push('**Do not use when**');
        lines.push('');
        variant.avoidWhen.forEach((item) => lines.push(`- ${item}`));
        lines.push('');
      }
      lines.push('```tsx');
      lines.push(variant.example);
      lines.push('```');
      lines.push('');
    });

    if (options.length) {
      lines.push('**Options**');
      lines.push('');
      options.forEach((variant) =>
        lines.push(`- **${variant.name}** — ${variant.how}`),
      );
      lines.push('');
    }

    lines.push('**Consider instead**');
    lines.push('');
    chart.alternatives.forEach((alternative) => {
      const recipe = recipes.find((entry) => entry.name === alternative.name);
      const href = recipe
        ? catalogAnchor(recipe.name)
        : alternative.name.toLowerCase();
      lines.push(`- [\`${alternative.name}\`](#${href}) — ${alternative.when}`);
    });
    lines.push('');
  });

  return `${lines.join('\n').trimEnd()}\n`;
};

/** The published machine-readable catalog. */
export const renderCatalogJson = (
  catalog: ChartMeta[],
  decisionTree: DecisionBranch[],
  globalRules: string[],
  recipes: CatalogRecipe[] = [],
): string =>
  `${JSON.stringify(
    {
      $schema: 'https://github.com/hacklehub/headless-charts/blob/main/src/catalog/types.ts',
      description:
        'Machine-readable guide to which chart in @headless-charts/react suits which question and data shape.',
      globalRules,
      decisionTree,
      recipes,
      charts: catalog,
    },
    null,
    2,
  )}\n`;
