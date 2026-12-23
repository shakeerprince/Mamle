// ============================================================
// Build script for Mamle provider extensions
// Bundles each provider into dist/{value}.js and syncs local bundle
// ============================================================

const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const PROVIDERS_DIR = path.join(__dirname, 'providers');
const DIST_DIR = path.join(__dirname, 'dist');
const APP_LOCAL_BUNDLE = path.join(
  __dirname,
  '..',
  'src',
  'lib',
  'sandbox',
  'localExtensions.json',
);

if (!fs.existsSync(DIST_DIR)) {
  fs.mkdirSync(DIST_DIR, { recursive: true });
}

const manifest = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8'),
);

async function build() {
  const localBundles = [];

  for (const provider of manifest) {
    const dir = path.join(PROVIDERS_DIR, provider.value);
    const plainEntry = path.join(dir, 'bundle.ts');
    const entryPoint = fs.existsSync(plainEntry) ? plainEntry : path.join(dir, 'index.ts');

    if (!fs.existsSync(entryPoint)) {
      console.warn(`Skipping ${provider.name}: no index.ts found`);
      continue;
    }

    try {
      const outPath = path.join(DIST_DIR, `${provider.value}.js`);
      await esbuild.build({
        entryPoints: [entryPoint],
        bundle: true,
        outfile: outPath,
        format: 'cjs',
        platform: 'neutral',
        target: 'es2015',
        supported: {
          'async-await': false,
          'async-generator': false,
          'optional-chain': false,
          'nullish-coalescing': false,
        },
        minify: false,
        sourcemap: false,
        external: ['axios', 'cheerio'],
      });

      const script = fs.readFileSync(outPath, 'utf8');
      localBundles.push({
        manifest: {
          ...provider,
          moduleFormat: 'single',
        },
        script,
      });

      console.log(`Built ${provider.name} -> dist/${provider.value}.js`);
    } catch (error) {
      console.error(`Failed to build ${provider.name}:`, error);
    }
  }

  // Write bundled JSON for 1-tap local installation inside the app
  fs.mkdirSync(path.dirname(APP_LOCAL_BUNDLE), { recursive: true });
  fs.writeFileSync(APP_LOCAL_BUNDLE, JSON.stringify(localBundles, null, 2));
  console.log(`Synced ${localBundles.length} local extension bundles -> ${APP_LOCAL_BUNDLE}`);
}

build().catch(console.error);
