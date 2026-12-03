const path = require('node:path');
const { launchSuiteTarget } = require('../shared/suite-coordinator.cjs');

const args = process.argv.slice(2);
const target = ['hub', 'widget', 'skin', 'hachimi'].includes(args[0]) ? args[0] : 'hub';
const coexist = args.includes('--coexist');
const flags = args.filter((f) => ['--enable', '--disable', '--quit', '--background'].includes(f));

launchSuiteTarget(target, {
  suiteRoot: path.resolve(__dirname, '..'),
  coexist,
  flags,
}).catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
