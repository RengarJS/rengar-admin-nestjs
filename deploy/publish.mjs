import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLACEHOLDER_HOSTS = new Set([
  'replace_with_server_host',
  'your-server-ip',
]);
const PLACEHOLDER_PASSWORDS = new Set([
  'replace_with_ssh_password',
  'your-ssh-password',
]);
const PLACEHOLDER_TAGS = new Set(['replace_with_image_tag']);

const HOST_PATTERN = /^[a-zA-Z0-9_.-]+$/;
const USER_PATTERN = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/;
const TAG_PATTERN = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/;

function parseConfigPath(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--config' || arg === '-c') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`${arg} 需要提供配置文件路径`);
      }
      return resolve(value);
    }
    if (arg.startsWith('--config=')) {
      const value = arg.slice('--config='.length);
      if (!value) {
        throw new Error('--config 需要提供配置文件路径');
      }
      return resolve(value);
    }
    throw new Error(`未知参数: ${arg}（支持 --config <路径>）`);
  }
  const envPath = process.env.CONFIG_FILE?.trim();
  if (envPath) {
    return resolve(envPath);
  }
  return join(ROOT, 'env', '.env.prod');
}

export function loadDeployConfig(cfgPath) {
  if (!existsSync(cfgPath)) {
    throw new Error(
      `配置文件不存在: ${cfgPath}（请参考 env/.env.example 在 env/.env.prod 中填写 DEPLOY_* 配置）`,
    );
  }
  const parsed = dotenv.parse(readFileSync(cfgPath, 'utf8'));
  const host = (parsed.DEPLOY_SSH_HOST ?? '').trim();
  const user = (parsed.DEPLOY_SSH_USER ?? '').trim();
  const portRaw = (parsed.DEPLOY_SSH_PORT ?? '').trim();
  const password = parsed.DEPLOY_SSH_PASSWORD ?? '';
  const imageTag = (parsed.DEPLOY_IMAGE_TAG ?? '').trim();

  if (!host || PLACEHOLDER_HOSTS.has(host) || !HOST_PATTERN.test(host)) {
    throw new Error(`无效的 DEPLOY_SSH_HOST: ${JSON.stringify(host)}`);
  }
  if (!user || !USER_PATTERN.test(user)) {
    throw new Error(`无效的 DEPLOY_SSH_USER: ${JSON.stringify(user)}`);
  }

  let port = 22;
  if (portRaw !== '') {
    if (!/^\d+$/.test(portRaw)) {
      throw new Error(`无效的 DEPLOY_SSH_PORT: ${JSON.stringify(portRaw)}`);
    }
    port = Number(portRaw);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`无效的 DEPLOY_SSH_PORT: ${port}（范围 1-65535）`);
  }

  if (PLACEHOLDER_PASSWORDS.has(password)) {
    throw new Error('DEPLOY_SSH_PASSWORD 不能使用占位值');
  }
  if (!imageTag || PLACEHOLDER_TAGS.has(imageTag) || !TAG_PATTERN.test(imageTag)) {
    throw new Error(`无效的 DEPLOY_IMAGE_TAG: ${JSON.stringify(imageTag)}`);
  }

  return { host, user, port, password, imageTag };
}

function main() {
  const cfgPath = parseConfigPath(process.argv.slice(2));
  const deployCfg = loadDeployConfig(cfgPath);
  const script = join(ROOT, 'deploy', 'deploy.sh');
  const target = `${deployCfg.user}@${deployCfg.host}`;
  const env = { ...process.env };
  let tempDir;

  try {
    if (deployCfg.password !== '') {
      tempDir = mkdtempSync(join(tmpdir(), 'rengar-nestjs-deploy-'));
      const secretPath = join(tempDir, 'password');
      writeFileSync(secretPath, deployCfg.password, { encoding: 'utf8', mode: 0o600 });
      chmodSync(secretPath, 0o600);

      const askpassPath = join(tempDir, 'askpass');
      writeFileSync(askpassPath, '#!/bin/sh\nexec cat "$RENGAR_PASSWORD_FILE"\n', {
        encoding: 'utf8',
        mode: 0o700,
      });
      chmodSync(askpassPath, 0o700);

      env.SSH_ASKPASS = askpassPath;
      env.SSH_ASKPASS_REQUIRE = 'force';
      env.DISPLAY = env.DISPLAY || ':0';
      env.RENGAR_PASSWORD_FILE = secretPath;
    }

    const result = spawnSync(
      'bash',
      [script, target, String(deployCfg.port), deployCfg.imageTag],
      { cwd: ROOT, env, stdio: 'inherit' },
    );
    if (result.error) {
      throw result.error;
    }
    if (typeof result.status === 'number') {
      process.exitCode = result.status;
    } else if (result.signal) {
      process.exitCode = 1;
    }
  } finally {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`部署失败: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
