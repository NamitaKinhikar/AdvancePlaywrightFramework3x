const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

const root = path.resolve(__dirname, '../..');
process.chdir(root);
dotenv.config({ path: path.join(root, '.env') });

const token = process.env.DEFLAKY_TOKEN || process.env.DEFLAKY_API_KEY;
if (!token) {
    throw new Error('Set DEFLAKY_API_KEY or DEFLAKY_TOKEN in .env before running DeFlaky.');
}

const command = 'npx playwright test src/tests/aiTests/e2e-checkout-flaky.spec.ts --project=chromium';
const startedAt = Date.now();
const run = spawnSync(
    `npx --yes deflaky-cli run -r 2 -c "${command}" --push`,
    {
        cwd: root,
        env: { ...process.env, DEFLAKY_TOKEN: token },
        stdio: 'inherit',
        shell: true,
    },
);

if (run.error) {
    throw run.error;
}

const resultsPath = path.join(root, '.deflaky', 'last-run.json');
if (!fs.existsSync(resultsPath)) {
    throw new Error('DeFlaky did not produce .deflaky/last-run.json.');
}

const report = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));
if (
    !report ||
    typeof report.command !== 'string' ||
    !Number.isInteger(report.runs) ||
    !report.result ||
    !Array.isArray(report.result.details) ||
    !Number.isFinite(Date.parse(report.date)) ||
    Date.parse(report.date) < startedAt - 1000
) {
    throw new Error('DeFlaky results are missing, stale, or have an unsupported format.');
}

const reportDir = path.join(root, 'tta-report');
fs.mkdirSync(reportDir, { recursive: true });
const dataPath = path.join(reportDir, 'deflaky-data.js');
const serializedReport = JSON.stringify(report).replace(/</g, '\\u003c');
fs.writeFileSync(dataPath, `window.DEFLAKY_DATA = ${serializedReport};\n`, 'utf8');
console.log(`DeFlaky data added to ${path.relative(root, dataPath)}.`);

if (run.status !== 0) {
    process.exitCode = run.status || 1;
}
