// Copies the KaTeX files the site serves from node_modules into wwwroot/lib/katex. The version is the one in
// package.json, where Dependabot sees it. After an update: npm ci && npm run vendor:katex. CI fails if that was skipped.
const fs = require('fs');
const path = require('path');

const from = path.dirname(require.resolve('katex/package.json'));
const to = path.join(__dirname, '..', 'samelhag.dev', 'wwwroot', 'lib', 'katex');

fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(path.join(to, 'fonts'), { recursive: true });
const copy = (file, name) => fs.copyFileSync(path.join(from, file), path.join(to, name));

copy('LICENSE', 'LICENSE.txt');
copy('dist/katex.min.css', 'katex.min.css');
copy('dist/katex.min.js', 'katex.min.js');
copy('dist/contrib/auto-render.min.js', 'auto-render.min.js');
fs.readdirSync(path.join(from, 'dist', 'fonts'))
  .filter((file) => file.endsWith('.woff2'))
  .forEach((file) => copy('dist/fonts/' + file, 'fonts/' + file));
