const fs = require('node:fs');
const source = fs.readFileSync('src/plugin.js', 'utf8');
fs.writeFileSync('main.js', source);
