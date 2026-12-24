import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import mysql from 'mysql2/promise';
import { loadEnvFile } from '../config/env.loader.js';
import { validateEnv } from '../config/env.schema.js';

async function syncData(): Promise<void> {
  const logger = new Logger('SyncData');
  loadEnvFile();
  const env = validateEnv(process.env);

  const sqlPath = resolve(import.meta.dirname, '../../sql/rengar_admin.sql');
  if (!existsSync(sqlPath)) {
    throw new Error(`SQL 文件不存在: ${sqlPath}`);
  }

  const sql = await readFile(sqlPath, 'utf-8');
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    charset: 'utf8mb4',
    multipleStatements: true,
  });

  try {
    logger.log(`开始同步初始化 SQL 数据: ${sqlPath}`);
    await connection.query(sql);
    logger.log('数据库初始化数据同步完成！');
  } finally {
    await connection.end();
  }
}

await syncData();
