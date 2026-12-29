import { spawn } from 'node:child_process';

const DEFAULT_API = 'http://localhost:8787';
const apiOrigin = String(process.env.EXPO_PUBLIC_VIBEFLOW_API || DEFAULT_API).replace(/\/+$/, '');
const shouldStartLocalProxy = apiOrigin === DEFAULT_API || apiOrigin === 'http://127.0.0.1:8787';
const children = new Set();
let stopping = false;

async function isHealthy() {
  try {
    const response = await fetch(`${apiOrigin}/health`, { signal: AbortSignal.timeout(1200) });
    const data = await response.json();
    return response.ok && data?.ok === true && data?.spotifyImport === true;
  } catch (error) {
    return false;
  }
}

function start(command, args, options = {}) {
  const child = spawn(command, args, { stdio: 'inherit', ...options });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 80).unref();
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

let proxy = null;
if (shouldStartLocalProxy && !(await isHealthy())) {
  proxy = start(process.execPath, ['server/proxy.js'], { env: process.env });
  proxy.once('exit', (code) => {
    if (!stopping && code) {
      console.error(`VibeFlow import service stopped with exit code ${code}.`);
      stop(code);
    }
  });

  let healthy = false;
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await isHealthy()) {
      healthy = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  if (!healthy) {
    console.error('VibeFlow import service did not start on http://localhost:8787.');
    if (proxy && !proxy.killed) proxy.kill('SIGTERM');
    process.exit(1);
  }
}

const expoCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const expo = start(expoCommand, ['expo', 'start', '--web', ...process.argv.slice(2)], {
  env: {
    ...process.env,
    EXPO_PUBLIC_VIBEFLOW_API: apiOrigin,
    EXPO_PUBLIC_SAAVN_PROXY:
      process.env.EXPO_PUBLIC_SAAVN_PROXY || `${apiOrigin}/api/saavn`,
  },
});

expo.once('exit', (code) => {
  if (!stopping) stop(code || 0);
});
