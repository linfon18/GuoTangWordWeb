const fs = require('fs');
const path = require('path');
const { standaloneArtIndex, output: artIndexPath } = require('./index-art.cjs');

const root = path.join(__dirname, '..');
const output = path.join(root, 'Temp', 'site');
const files = ['index.html', 'styles.css', 'sw.js', 'manifest.webmanifest'];
const directories = ['app', 'assets', 'data', 'licenses'];
const maxBytes = 25000000;

function releaseFiles() {
  function list(name) {
    const source = path.join(root, name);
    const stat = fs.statSync(source);
    if (stat.isDirectory()) return fs.readdirSync(source).flatMap(part => list(`${name}/${part}`));
    if (stat.size > maxBytes) throw new Error(`${name} > 25 MB`);
    return [{ name, bytes: stat.size }];
  }
  return directories.flatMap(name => list(name));
}

function offlineManifest() {
  return JSON.stringify(releaseFiles());
}

function copy(source, target) {
  const stat = fs.statSync(source);
  if (stat.isDirectory()) {
    fs.mkdirSync(target, { recursive: true });
    fs.readdirSync(source).forEach(name => copy(path.join(source, name), path.join(target, name)));
    return;
  }
  if (stat.size > maxBytes) throw new Error(`${path.relative(root, source)} > 25 MB`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

if (require.main === module) {
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error('Missing index.html');
  if (fs.readFileSync(artIndexPath, 'utf8').replace(/\r\n/g, '\n') !== standaloneArtIndex()) {
    throw new Error('Refresh the artwork index with node tools/index-art.cjs');
  }
  fs.mkdirSync(output, { recursive: true });
  const physicalTemp = fs.realpathSync(path.dirname(output));
  if (physicalTemp !== path.join(fs.realpathSync(root), 'Temp') ||
      fs.realpathSync(output) !== path.join(physicalTemp, 'site')) throw new Error('Invalid output directory');
  fs.rmSync(output, { recursive: true, force: true });
  files.concat(directories).forEach(name => {
    if (fs.existsSync(path.join(root, name))) copy(path.join(root, name), path.join(output, name));
  });
  fs.writeFileSync(path.join(output, 'data', 'offline-all.json'), offlineManifest());
  console.log(`Static site: ${output}`);
}

module.exports = { root, files, directories, offlineManifest };
