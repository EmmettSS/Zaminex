// Tailwind emits fixed lengths for borders, rings and preflight defaults.
// Map-engine styles retain their own coordinate system, as required by Leaflet.
export default {
  plugins: [{
    postcssPlugin: 'zaminex-rem-lengths',
    OnceExit(root) {
      root.walkDecls(declaration => {
        if (declaration.source?.input.file?.includes('/leaflet/')) return;
        declaration.value = declaration.value.replace(
          /(?<![\w.-])(-?\d*\.?\d+(?:e[+-]?\d+)?)px\b/gi,
          (_, value) => `${Number(value) / 16}rem`,
        );
      });
    },
  }],
};
