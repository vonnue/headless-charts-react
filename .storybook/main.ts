import { defineMain } from '@storybook/react-vite/node';

export default defineMain({
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
  addons: [
    '@storybook/addon-links',
    '@storybook/addon-themes',
    '@chromatic-com/storybook',
    '@storybook/addon-docs',
    '@storybook/addon-vitest',
  ],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  docs: {},
  // The library's vite.config.ts runs vite-plugin-dts, which Storybook's
  // preview build would otherwise run too. Without `build.lib` it rolls up
  // the published `dist/index.d.ts` (or fails when `dist/` is absent), so
  // drop it here; `yarn build` still generates declarations.
  viteFinal: (config) => {
    config.plugins = (config.plugins ?? [])
      .flat(Infinity)
      .filter((plugin) => (plugin as { name?: string } | null)?.name !== 'vite:dts');
    return config;
  },
  typescript: {
    reactDocgen: 'react-docgen-typescript',
  },
  features: {
    experimentalTestSyntax: true,
  },
});
