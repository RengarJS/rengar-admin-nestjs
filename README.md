# Rengar Admin NestJS 后台管理系统

基于 NestJS 12、TypeORM（MySQL）与 Redis 构建的现代化后台管理系统，1:1 完整还原 [rengar-admin-python](../rengar-admin-python) 的全部接口、参数、鉴权逻辑、Redis 缓存键及 MySQL 表结构，可直接无缝连接同一份 MySQL 数据库与 Redis 服务。

## 技术栈

- **框架**: NestJS 12 (TypeScript / ESM)
- **数据库**: MySQL 8.0 + TypeORM (`@nestjs/typeorm` + `mysql2`)
- **缓存**: Redis (`ioredis`)
- **参数校验**: Zod 4 + `StandardSchemaValidationPipe`（支持 camelCase 与 snake_case 入参）
- **认证鉴权**: JWT (`@nestjs/jwt`) + Redis Token 白名单与权限缓存 + Bcrypt (`bcryptjs`)
- **接口文档**: Swagger (`@nestjs/swagger`, `/docs`)
- **测试与检查**: Vitest + Supertest + Oxlint

## 环境配置

沿用 Python 项目的环境配置方式，支持 `dev`、`test`、`prod` 三种环境，默认监听 `127.0.0.1:8000`：

```bash
cp env/.env.example env/.env.dev
# 按实际情况修改 env/.env.dev 中的 MySQL / Redis / JWT 配置
```

## 常用命令

```bash
# 安装依赖
pnpm install

# 同步初始化 SQL 数据（执行 sql/rengar_admin.sql，包含建表与菜单、接口、角色、管理员等初始数据；会重建表，建议空库执行）
env=dev pnpm run sync:data

# 增量同步受控接口到 apis 表（按 method + path 幂等更新，保留既有 ID 与手动禁用状态）
env=dev pnpm run sync:api

# 数据库迁移（首次使用空库且未执行 sync:data 时执行；复用已有库时无需重复建表）
env=dev pnpm run migration:run

# （可选）单独初始化默认管理员账户（用户名: admin, 密码: admin@2027）
env=dev pnpm run sync:user

# 启动开发服务器（env=dev，默认 http://127.0.0.1:8000）
pnpm run dev

# 构建并启动生产服务
pnpm run build
pnpm run start:prod

# 单元测试 / E2E 契约测试 / Lint
pnpm test
pnpm run test:e2e
pnpm run lint
```

## 接口文档

启动服务后访问：
- Swagger UI: `http://127.0.0.1:8000/docs`

## 项目目录结构

```text
rengar-admin-nestjs/
├── env/
│   └── .env.example                 # 环境变量模板（与 Python 变量名一致）
├── sql/
│   └── rengar_admin.sql             # 初始化 SQL（建表与基础数据）
├── src/
│   ├── common/                      # 常量、枚举转换器、装饰器、异常过滤器、校验管道、工具类
│   ├── config/                      # 多环境配置加载与 Zod 校验
│   ├── database/                    # BaseEntity、TypeORM 模块、DataSource 与 Migration
│   ├── redis/                       # Redis 连接与封装
│   ├── modules/                     # 按业务领域划分的功能模块
│   │   ├── auth/                    # 登录、详情、登出、改密、JWT/RBAC 全局守卫
│   │   ├── captcha/                 # 图形验证码生成与校验
│   │   ├── user/                    # 用户管理
│   │   ├── role/                    # 角色管理、菜单配置与接口配置
│   │   ├── menu/                    # 菜单/按钮树与自动编码
│   │   └── api/                     # 后端接口管理
│   ├── scripts/                     # CLI 脚本（sync-data、sync-api、sync-user）
│   ├── app.module.ts                # 根模块
│   ├── app.setup.ts                 # CORS / Swagger / 生命周期装配
│   └── main.ts                      # 启动入口
└── test/
    └── app.e2e-spec.ts              # 全量接口契约 E2E 测试
```

## 生产部署

在项目根目录支持以下两种部署方式（需要 SSH、Docker Buildx、Node.js 24、pnpm 和已安装的项目依赖。镜像按锁文件安装生产依赖）：

1. **读取本机 `DEPLOY_*` 配置（推荐）**：在被 `.gitignore` 忽略的 `env/.env.prod`（或通过 `CONFIG_FILE` / `--config` 指定的文件）中填写模板里的 `DEPLOY_SSH_HOST`、`DEPLOY_SSH_USER`、`DEPLOY_SSH_PORT`、`DEPLOY_SSH_PASSWORD`、`DEPLOY_IMAGE_TAG`（若使用 SSH 密钥登录可留空 `DEPLOY_SSH_PASSWORD`），然后执行：
   ```bash
   pnpm run deploy
   # 或：./deploy/deploy.sh
   # 或指定配置文件：node deploy/publish.mjs --config env/.env.dev
   ```
   部署脚本会通过临时 `SSH_ASKPASS` 文件安全传递 `DEPLOY_SSH_PASSWORD`（执行完毕自动清理），不会将密码暴露在命令行参数中。

2. **直接传参**：`pnpm run deploy root@服务器地址 22 1.0.0`，最后一个参数为镜像标签。

服务器需要 Docker、Bash、flock、curl 和 Python 3。预先配置 `/opt/rengar-admin-nestjs/env/.env.prod`（权限 600），填写 DB_HOST、DB_PORT、DB_DATABASE、DB_USERNAME、DB_PASSWORD、REDIS_HOST、REDIS_PORT、REDIS_DB、REDIS_PASSWORD、TOKEN_SECRET_KEY、TOKEN_ALGORITHM、TOKEN_EXPIRE_MINUTES。使用 shared-services 网络中的 mysql8 和 redis。脚本不上传本地凭据，不运行初始化或迁移。

部署会替换当前对外服务的后端。脚本先在临时回环端口检查验证码接口，再接管 `127.0.0.1:8000`，切换可能短暂中断。正式端口或 `https://rengar-admin-api.rengarjs.cn` 检查失败时恢复原服务。跨框架切换保留已停止的旧容器。
