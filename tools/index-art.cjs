const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const artwork = path.join(root, 'assets', 'Art');
const output = path.join(root, 'data', 'standalone-art.json');

function standaloneArtIndex() {
  const keys = fs.readdirSync(artwork, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.webp'))
    .map(entry => entry.name.slice(0, -5))
    .sort();
  return `${JSON.stringify(keys, null, 2)}\n`;
}

if (require.main === module) fs.writeFileSync(output, standaloneArtIndex());

module.exports = { standaloneArtIndex, output };
