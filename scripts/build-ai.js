// The helper that AI apps start (helper/), as one file with everything in it: dist-ai/pandora-mcp.mjs.
const path = require('path');
const root = path.join(__dirname, '..');
require('esbuild').buildSync({
  entryPoints: [path.join(root, 'helper', 'pandora-mcp.mjs')], outfile: path.join(root, 'dist-ai', 'pandora-mcp.mjs'), bundle: true, platform: 'node', format: 'esm', target: 'node20', minify: true, legalComments: 'inline',
  banner: { js: "import{createRequire as __pandoraRequire}from'node:module';const require=__pandoraRequire(import.meta.url);" }
});
