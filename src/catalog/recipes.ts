import type { CatalogRecipe } from './types';

/**
 * Copy-pasteable ChartFrame composition for a bars+line combo. Kept in one
 * place so the catalog entry and the type-checked fixture stay identical.
 */
export const BARS_AND_LINE_EXAMPLE = `<ChartFrame
  id="revenue-vs-margin"
  className="w-full h-64"
  data={data}
  x={{ type: 'band', key: 'month' }}
  y={{ left: { type: 'linear', start: 0 }, right: { type: 'linear' } }}
  margin={{ right: 50 }}
>
  <BarChart.Marks y={[{ key: 'revenue', className: 'text-blue-500' }]} />
  <LineChart.Marks y={[{ key: 'margin', className: 'text-amber-500' }]} yAxis="right" />
  <Axis side="bottom" />
  <Axis side="left" />
  <Axis side="right" tickFormat=".0%" />
</ChartFrame>`;

/** Bars and a line on shared scales — the catalog answer for “combo chart”. */
export const barsAndLineRecipe: CatalogRecipe = {
  kind: 'recipe',
  name: 'Bars + line',
  aliases: ['combo chart', 'bar and line chart', 'dual axis bar line'],
  summary:
    'Composes a bar series and a line series on shared scales with ChartFrame: one x, a second y on the right, and one tooltip.',
  example: BARS_AND_LINE_EXAMPLE,
};

/** Composition snippets in the catalog, not attached to a single chart component. */
export const catalogRecipes: CatalogRecipe[] = [barsAndLineRecipe];
