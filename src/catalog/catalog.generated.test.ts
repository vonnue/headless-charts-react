import { describe, expect, it } from 'vitest';

// Imported as text rather than read with `fs` so this test needs no node types.
import indexSource from '../index.tsx?raw';
import {
  catalogRecipes,
  chartCatalog,
  chartTypeIndex,
  chartWrapperIndex,
  decisionTree,
  globalRules,
  resolveChartRequest,
} from '.';
import { renderAgentsMarkdown, renderCatalogJson } from './render';
import { isCatalogRecipe, isNamedChartType } from './types';
import recipeExamplesSource from './recipes.example.tsx?raw';

/**
 * Exports that are composition primitives, not charts: they have no meta.ts
 * and no catalog entry (#101).
 */
const NOT_CHARTS = ['ChartFrame', 'Axis', 'ReferenceLine'];

/** Chart component names re-exported from the package entry point. */
const exportedComponents = (): string[] =>
  [
    ...indexSource.matchAll(
      /export \{ default as (\w+) \} from '@\/components\/[^']+'/g,
    ),
  ]
    .map((match) => match[1])
    .filter((name) => !NOT_CHARTS.includes(name));

const catalogNames = chartCatalog.map((chart) => chart.name);
/** Exported components that render a catalog chart with props pinned. */
const wrapperNames = chartWrapperIndex.map((entry) => entry.wrapper.name);

describe('catalog integrity', () => {
  it('covers every chart exported from the package', () => {
    // Wrapper names count as covered exports.
    const missing = exportedComponents().filter(
      (name) => !catalogNames.includes(name) && !wrapperNames.includes(name),
    );
    expect(
      missing,
      `Charts exported from src/index.tsx with no meta.ts: ${missing.join(', ')}`,
    ).toEqual([]);
  });

  it('does not describe charts that are not exported', () => {
    const exported = exportedComponents();
    const orphans = catalogNames.filter((name) => !exported.includes(name));
    expect(
      orphans,
      `Catalog entries with no matching export: ${orphans.join(', ')}`,
    ).toEqual([]);
  });

  it('has no duplicate entries', () => {
    expect(new Set(catalogNames).size).toBe(catalogNames.length);
  });

  it('exports every wrapper from the package root', () => {
    const exported = exportedComponents();
    const unexported = wrapperNames.filter((name) => !exported.includes(name));
    expect(
      unexported,
      `Wrappers not exported from src/index.tsx: ${unexported.join(', ')}`,
    ).toEqual([]);
  });

  it('points every wrapper variant at a chart-type variant on the same meta', () => {
    const broken = chartWrapperIndex
      .filter(
        ({ wrapper, chart }) =>
          wrapper.variant !== undefined &&
          !(chart.variants ?? []).some(
            (v) => isNamedChartType(v) && v.name === wrapper.variant,
          ),
      )
      .map(({ wrapper, chart }) => `${chart.name} -> ${wrapper.name} -> ${wrapper.variant}`);
    expect(broken, `Unresolvable wrapper variants: ${broken.join(', ')}`).toEqual([]);
  });

  it('only recommends alternatives that exist', () => {
    const recipeNames = catalogRecipes.map((recipe) => recipe.name);
    const broken = chartCatalog.flatMap((chart) =>
      chart.alternatives
        .filter(
          (alternative) =>
            !catalogNames.includes(alternative.name) &&
            !recipeNames.includes(alternative.name),
        )
        .map((alternative) => `${chart.name} -> ${alternative.name}`),
    );
    expect(broken, `Unresolvable alternatives: ${broken.join(', ')}`).toEqual([]);
  });

  it('never recommends a chart as its own alternative', () => {
    const selfReferences = chartCatalog
      .filter((chart) =>
        chart.alternatives.some((alternative) => alternative.name === chart.name),
      )
      .map((chart) => chart.name);
    expect(selfReferences).toEqual([]);
  });

  it('routes every decision-tree option to a real chart', () => {
    const broken = decisionTree.flatMap((branch) =>
      branch.options
        .filter((option) => !catalogNames.includes(option.name))
        .map((option) => `${branch.intent} -> ${option.name}`),
    );
    expect(broken, `Unresolvable decision options: ${broken.join(', ')}`).toEqual(
      [],
    );
  });

  it('reaches every chart from at least one decision branch', () => {
    const routed = new Set(
      decisionTree.flatMap((branch) => branch.options.map((o) => o.name)),
    );
    const unreachable = catalogNames.filter((name) => !routed.has(name));
    expect(
      unreachable,
      `Charts no decision branch leads to: ${unreachable.join(', ')}`,
    ).toEqual([]);
  });

  // A chart's first intent is the question it is the characteristic answer to,
  // so it must be a candidate in that branch. Later intents are secondary uses
  // and may legitimately be left off that branch's shortlist.
  it('lists each chart as a candidate for its primary intent', () => {
    const mismatched = chartCatalog
      .filter((chart) => {
        const branch = decisionTree.find((b) => b.intent === chart.intents[0]);
        return !branch || !branch.options.some((o) => o.name === chart.name);
      })
      .map((chart) => `${chart.name} claims ${chart.intents[0]}`);
    expect(
      mismatched,
      `Primary intents claimed but not routed: ${mismatched.join(', ')}`,
    ).toEqual([]);
  });

  it.each(chartCatalog.map((chart) => [chart.name, chart] as const))(
    '%s has usable guidance',
    (name, chart) => {
      expect(chart.useWhen.length, `${name} needs useWhen entries`).toBeGreaterThan(0);
      expect(
        chart.avoidWhen.length,
        `${name} needs avoidWhen entries — negative guidance is what narrows a choice`,
      ).toBeGreaterThan(0);
      expect(chart.alternatives.length).toBeGreaterThan(0);
      expect(chart.data.encodings.length).toBeGreaterThan(0);
      expect(chart.requiredProps).toContain('id');
      expect(chart.example).toContain(`<${name}`);
      expect(chart.example, `${name} example must set a unique id`).toMatch(
        /id="[^"]+"/,
      );
      expect(chart.summary.endsWith('.')).toBe(true);
    },
  );
});

// Snapshot paths are resolved relative to this test file.
describe('named chart types', () => {
  const allNames = [
    ...chartCatalog.flatMap((chart) => [chart.name, ...chart.aliases]),
    ...chartTypeIndex.flatMap((entry) => [
      entry.variant.name,
      ...entry.variant.aliases,
    ]),
    // Wrapper names join the set: a wrapper name may not be claimed twice.
    ...wrapperNames,
    ...catalogRecipes.flatMap((recipe) => [recipe.name, ...recipe.aliases]),
  ].map((name) => name.toLowerCase());

  it('has no name or alias claimed twice', () => {
    const seen = new Set<string>();
    const duplicates = allNames.filter((name) => {
      if (seen.has(name)) return true;
      seen.add(name);
      return false;
    });
    expect(
      duplicates,
      `A name resolving to two different charts is ambiguous: ${duplicates.join(', ')}`,
    ).toEqual([]);
  });

  it('never aliases a chart to another chart’s component name', () => {
    const componentNames = new Set(
      chartCatalog.map((chart) => chart.name.toLowerCase()),
    );
    const collisions = chartCatalog.flatMap((chart) =>
      chart.aliases
        .filter(
          (alias) =>
            componentNames.has(alias.toLowerCase()) &&
            alias.toLowerCase() !== chart.name.toLowerCase(),
        )
        .map((alias) => `${chart.name} -> ${alias}`),
    );
    expect(collisions).toEqual([]);
  });

  it('never uses a wrapper name as an alias', () => {
    const wrappers = new Set(wrapperNames.map((name) => name.toLowerCase()));
    const collisions = [
      ...chartCatalog.flatMap((chart) => chart.aliases),
      ...chartTypeIndex.flatMap((entry) => entry.variant.aliases),
      ...catalogRecipes.flatMap((recipe) => recipe.aliases),
    ].filter((alias) => wrappers.has(alias.toLowerCase()));
    expect(collisions).toEqual([]);
  });

  it('keeps aliases lowercase so lookups are predictable', () => {
    const wrongCase = allNames.filter(
      (name, index) =>
        index >= chartCatalog.length && name !== name.toLowerCase(),
    );
    expect(wrongCase).toEqual([]);
  });

  it.each(chartTypeIndex.map((e) => [`${e.variant.name} (${e.chart.name})`, e] as const))(
    '%s is usable',
    (_label, entry) => {
      expect(entry.variant.aliases.length).toBeGreaterThan(0);
      expect(entry.variant.useWhen.length).toBeGreaterThan(0);
      expect(entry.variant.summary.endsWith('.')).toBe(true);
      // The example must render the base component, not some other chart.
      expect(entry.variant.example).toContain(`<${entry.chart.name}`);
      expect(entry.variant.example).toMatch(/id="[^"]+"/);
    },
  );

  it('resolves component names, chart aliases and specialised types alike', () => {
    expect(resolveChartRequest('BarChart')?.chart?.name).toBe('BarChart');
    expect(resolveChartRequest('dumbbell chart')?.chart?.name).toBe('RangePlot');

    const waterfall = resolveChartRequest('waterfall');
    expect(waterfall?.chart?.name).toBe('BarChart');
    expect(waterfall?.variant?.name).toBe('Waterfall chart');

    const streamgraph = resolveChartRequest('  Stream Graph  ');
    expect(streamgraph?.chart?.name).toBe('AreaChart');
    expect(streamgraph?.variant?.how).toContain('streamgraph');

    expect(resolveChartRequest('not a real chart')).toBeUndefined();
  });

  it('resolves combo-chart aliases to the Bars + line recipe, not LineChart', () => {
    for (const request of [
      'combo chart',
      'bar and line chart',
      'dual axis bar line',
      'Bars + line',
    ]) {
      const resolved = resolveChartRequest(request);
      expect(resolved?.recipe?.name, request).toBe('Bars + line');
      expect(resolved?.chart, request).toBeUndefined();
      expect(resolved?.recipe?.example, request).toContain('<ChartFrame');
      expect(resolved?.recipe?.example, request).toContain('<BarChart.Marks');
      expect(resolved?.recipe?.example, request).toContain('<LineChart.Marks');
      expect(resolved?.recipe?.example, request).toContain('<Axis');
    }

    const dual = resolveChartRequest('two axis chart');
    expect(dual?.chart?.name).toBe('LineChart');
    expect(dual?.variant?.name).toBe('Dual-axis line chart');
    const secondary = resolveChartRequest('secondary axis chart');
    expect(secondary?.chart?.name).toBe('LineChart');
    expect(secondary?.variant?.name).toBe('Dual-axis line chart');
  });

  // The union makes this unrepresentable in TypeScript; the check exists because
  // the same shape ships as catalog.json, which nothing type-checks on the way in.
  it('tags every variant as either a chart type or an option', () => {
    const untagged = chartCatalog.flatMap((chart) =>
      (chart.variants ?? [])
        .map((variant) => variant as { kind: string; name: string })
        .filter((v) => v.kind !== 'chart-type' && v.kind !== 'option')
        .map((v) => `${chart.name} -> ${v.name}`),
    );
    expect(untagged).toEqual([]);
  });

  it('gives every chart at least one alias', () => {
    const bare = chartCatalog
      .filter((chart) => chart.aliases.length === 0)
      .map((chart) => chart.name);
    expect(bare).toEqual([]);
  });

  it('describes the specialised types the user asked about', () => {
    const find = (name: string) =>
      chartTypeIndex.find((e) => e.variant.name.toLowerCase() === name);
    expect(find('streamgraph')?.chart?.name).toBe('AreaChart');
    expect(find('waterfall chart')?.chart?.name).toBe('BarChart');
    expect(
      chartCatalog
        .find((c) => c.name === 'BarChart')
        ?.variants?.filter(isNamedChartType)
        .map((v) => v.name),
    ).toContain('Histogram');
  });
});

describe('catalog recipes', () => {
  it('tags every recipe as kind recipe', () => {
    expect(catalogRecipes.length).toBeGreaterThan(0);
    expect(catalogRecipes.every(isCatalogRecipe)).toBe(true);
  });

  it.each(catalogRecipes.map((recipe) => [recipe.name, recipe] as const))(
    '%s is usable',
    (_name, recipe) => {
      expect(recipe.aliases.length).toBeGreaterThan(0);
      expect(recipe.aliases.every((alias) => alias === alias.toLowerCase())).toBe(
        true,
      );
      expect(recipe.summary.endsWith('.')).toBe(true);
      expect(recipe.example).toMatch(/id="[^"]+"/);
      expect(recipe.example).toContain('<ChartFrame');
    },
  );

  it('type-checks recipe examples against the shipped ChartFrame API', () => {
    const compact = (value: string) => value.replace(/\s+/g, ' ').trim();
    const source = compact(recipeExamplesSource);
    for (const recipe of catalogRecipes) {
      expect(
        source,
        `${recipe.name} example must appear in recipes.example.tsx so tsc checks it`,
      ).toContain(compact(recipe.example));
    }
  });
});

describe('generated artefacts', () => {
  it('AGENTS.md is up to date', async () => {
    await expect(
      renderAgentsMarkdown(chartCatalog, decisionTree, globalRules, catalogRecipes),
    ).toMatchFileSnapshot('../../AGENTS.md');
  });

  it('catalog.json is up to date', async () => {
    await expect(
      renderCatalogJson(chartCatalog, decisionTree, globalRules, catalogRecipes),
    ).toMatchFileSnapshot('../../catalog.json');
  });
});
