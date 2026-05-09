#!/usr/bin/env node
// resolve-plugin-dir.cjs — Cross-platform plugin directory resolution
//
// Replaces `ls -dt .../[0-9]*/` shell glob that breaks in Windows Claude Code
// harness bash -c subprocess (path separator / env / cwd differences).
//
// Uses fs.readdirSync with numeric (semver) sort for reliable cross-platform
// behavior. Outputs the resolved plugin directory path to stdout.
//
// Precedence:
//   1. CLAUDE_PLUGIN_ROOT / PLUGIN_ROOT env var
//   2. Latest versioned cache dir under CLAUDE_CONFIG_DIR
//   3. Marketplace plugin directory

const fs = require('fs');
const path = require('path');

const homeDir = require('os').homedir();
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(homeDir, '.claude');

function findPluginDir() {
  // 1. Env var override (CLAUDE_PLUGIN_ROOT or PLUGIN_ROOT)
  const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || process.env.PLUGIN_ROOT;
  if (pluginRoot) {
    const base = pluginRoot.replace(/[/\\]+$/, '');
    for (const suffix of ['', '/plugin']) {
      const candidate = base + suffix;
      if (fs.existsSync(path.join(candidate, 'scripts', 'version-check.js'))) {
        return candidate;
      }
    }
  }

  // 2. Versioned cache directories (replaces `ls -dt .../[0-9]*/`)
  const cacheBase = path.join(CLAUDE_DIR, 'plugins/cache/thedotmack/claude-mem');
  if (fs.existsSync(cacheBase)) {
    const entries = fs.readdirSync(cacheBase, { withFileTypes: true })
      .filter(e => e.isDirectory() && /^\d/.test(e.name))
      .map(e => e.name)
      .sort(semverSort);
    for (const ver of entries) {
      const dir = path.join(cacheBase, ver);
      for (const suffix of ['', '/plugin']) {
        const candidate = dir + suffix;
        if (fs.existsSync(path.join(candidate, 'scripts', 'version-check.js'))) {
          return candidate;
        }
      }
    }
  }

  // 3. Marketplace fallback
  const mktBase = path.join(CLAUDE_DIR, 'plugins/marketplaces/thedotmack/plugin');
  if (fs.existsSync(path.join(mktBase, 'scripts', 'version-check.js'))) {
    return mktBase;
  }

  return null;
}

function semverSort(a, b) {
  const aP = a.split('.').map(Number);
  const bP = b.split('.').map(Number);
  for (let i = 0; i < Math.max(aP.length, bP.length); i++) {
    const diff = (bP[i] || 0) - (aP[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const pluginDir = findPluginDir();
if (!pluginDir) {
  console.error('claude-mem: plugin directory not found');
  process.exit(1);
}

process.stdout.write(pluginDir);
