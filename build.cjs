const fs = require('node:fs');
const source = fs.readFileSync('src/plugin.js', 'utf8');
const documents = fs.readFileSync('src/agent-documents.js', 'utf8');
fs.writeFileSync('main.js', source.replace('/* nosourcemap */', () => documents + '\n/* nosourcemap */'));
