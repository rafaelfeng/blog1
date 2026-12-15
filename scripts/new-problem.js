#!/usr/bin/env node
// npm run new -- <book> <chapter> <file-name>
// Example: npm run new -- osn-smp algebra 03-vieta
'use strict';
const fs = require('fs');
const path = require('path');

const [book, chapter, name] = process.argv.slice(2);
if (!book || !chapter || !name) {
  console.log('Usage: npm run new -- <book> <chapter> <file-name>');
  process.exit(1);
}
const dir = path.resolve(__dirname, '..', 'content', book, chapter);
if (!fs.existsSync(dir)) {
  console.log(`Folder content/${book}/${chapter}/ does not exist. Add the chapter to content/${book}/book.yml and create the folder first.`);
  process.exit(1);
}
const file = path.join(dir, `${name.replace(/\.tex$/, '')}.tex`);
if (fs.existsSync(file)) { console.log(`${file} already exists`); process.exit(1); }
const tpl = fs.readFileSync(path.resolve(__dirname, '..', 'templates', 'problem.tex'), 'utf8')
  .replace('id: CHANGE-ME', `id: ${`${book}-${chapter}-${name}`.replace(/[^\w-]/g, '-')}`);
fs.writeFileSync(file, tpl);
console.log(`Created ${path.relative(process.cwd(), file)}`);
