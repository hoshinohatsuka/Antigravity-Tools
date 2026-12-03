const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { stopHachimiPet, updateSuiteConfig, DEFAULT_SUITE_CONFIG } = require('../shared/suite-coordinator.cjs');

const DEFAULT_TARGET = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'hachimi-pet');

function syncHachimiPlugin({
  suiteRoot = path.resolve(__dirname, '..'),
  sourceDir = path.join(suiteRoot, 'Antigravity-Hachimi-Pet', 'plugin'),
  targetDir = DEFAULT_TARGET,
  configPath = DEFAULT_SUITE_CONFIG,
} = {}) {
  if (!fs.existsSync(path.join(sourceDir, 'plugin.json'))) {
    throw new Error(`源插件目录不完整: ${sourceDir}`);
  }
  const resolvedTarget = path.resolve(targetDir);
  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
  fs.rmSync(resolvedTarget, { recursive: true, force: true });
  fs.cpSync(sourceDir, resolvedTarget, { recursive: true });
  updateSuiteConfig({ suiteRoot }, configPath);
  return { ok: true, sourceDir, targetDir: resolvedTarget, suiteRoot };
}

async function main() {
  const argTarget = process.argv.find((a) => a.startsWith('--target='))?.slice(9);
  const targetDir = argTarget || DEFAULT_TARGET;
  await stopHachimiPet().catch(() => false);
  const res = syncHachimiPlugin({ targetDir });
  console.log(JSON.stringify(res, null, 2));
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { syncHachimiPlugin, DEFAULT_TARGET };
