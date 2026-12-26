#!/usr/bin/env node
// Refreshes tauri/src with the current web app files and syncs the Tauri
// version fields to ../VERSION (the source of truth). Runs automatically
// before every `tauri build` (beforeBuildCommand) and via `npm run sync`.
const fs = require('fs');
const path = require('path');

const TAURI_DIR = path.resolve(__dirname, '..');
const APP_DIR = path.resolve(TAURI_DIR, '..');
const SRC_DIR = path.join(TAURI_DIR, 'src');

const VERSION = fs.readFileSync(path.join(APP_DIR, 'VERSION'), 'utf8').trim();
if (!/^\d+\.\d+\.\d+$/.test(VERSION)) {
  console.error(`VERSION is not MAJOR.MINOR.PATCH: "${VERSION}" (${path.join(APP_DIR, 'VERSION')})`);
  process.exit(1);
}

const FILES = [
  'index.html',
  'mnemonics.html',
  'help.html',
  'DEMO.html',
  'manifest.json',
];

fs.rmSync(SRC_DIR, { recursive: true, force: true });
fs.mkdirSync(SRC_DIR, { recursive: true });

for (const name of FILES) {
  fs.copyFileSync(path.join(APP_DIR, name), path.join(SRC_DIR, name));
}

// Every image asset in the app root (favicons and any other root images).
for (const name of fs.readdirSync(APP_DIR)) {
  if (/\.(png|ico)$/i.test(name) && fs.statSync(path.join(APP_DIR, name)).isFile()) {
    fs.copyFileSync(path.join(APP_DIR, name), path.join(SRC_DIR, name));
  }
}

fs.cpSync(path.join(APP_DIR, 'icons'), path.join(SRC_DIR, 'icons'), { recursive: true });
fs.copyFileSync(path.join(APP_DIR, 'VERSION'), path.join(SRC_DIR, 'VERSION'));

function updateJson(file, mutate) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  mutate(data);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

updateJson(path.join(TAURI_DIR, 'package.json'), (pkg) => {
  pkg.version = VERSION;
});

const lockPath = path.join(TAURI_DIR, 'package-lock.json');
if (fs.existsSync(lockPath)) {
  updateJson(lockPath, (lock) => {
    lock.version = VERSION;
    if (lock.packages && lock.packages['']) lock.packages[''].version = VERSION;
  });
}

updateJson(path.join(TAURI_DIR, 'src-tauri', 'tauri.conf.json'), (conf) => {
  conf.version = VERSION;
});

const cargoPath = path.join(TAURI_DIR, 'src-tauri', 'Cargo.toml');
let cargo = fs.readFileSync(cargoPath, 'utf8');
cargo = cargo.replace(/^version = "[^"]*"/m, `version = "${VERSION}"`);
fs.writeFileSync(cargoPath, cargo);

const cargoLockPath = path.join(TAURI_DIR, 'src-tauri', 'Cargo.lock');
if (fs.existsSync(cargoLockPath)) {
  let cargoLock = fs.readFileSync(cargoLockPath, 'utf8');
  const entry = /(\[\[package\]\]\nname = "mnemonics"\nversion = ")[^"]*"/;
  if (!entry.test(cargoLock)) {
    console.error('Cargo.lock has no [[package]] entry for "mnemonics"');
    process.exit(1);
  }
  cargoLock = cargoLock.replace(entry, `$1${VERSION}"`);
  fs.writeFileSync(cargoLockPath, cargoLock);
}

console.log(`Synced tauri/src and Tauri version fields to ${VERSION}`);
