#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
if [[ $# == 0 ]]; then
  exec node deploy/publish.mjs
fi
if [[ $# != 3 || ! $1 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]*@[a-zA-Z0-9_.-]+$ || ! $2 =~ ^[0-9]+$ || ! $3 =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
  echo "用法: $0 [用户名@服务器 SSH端口 镜像版本]" >&2
  echo "不传参数时默认从 env/.env.prod（或 CONFIG_FILE）读取 DEPLOY_* 配置。" >&2
  exit 2
fi
image=rengar-admin-nestjs:$3
remote=(ssh -p "$2" "$1")
pnpm run build
docker buildx build --platform linux/amd64 --load -f deploy/Dockerfile -t "$image" .
docker save "$image" | gzip -1 | "${remote[@]}" 'set -o pipefail; gunzip | docker load'
"${remote[@]}" "bash -s -- '$image'" <<'REMOTE'
set -Eeuo pipefail
exec 9>/run/lock/rengar-admin-backend.lock
flock -n 9 || exit 1
image=$1
name=rengar-admin-nestjs
config=/opt/rengar-admin-nestjs/env/.env.prod
[[ -r $config ]] || { echo "缺少生产配置 $config" >&2; exit 1; }
for key in DB_HOST DB_DATABASE DB_USERNAME REDIS_HOST; do grep -q "^$key=." "$config"; done
grep -Eq '^TOKEN_SECRET_KEY=.' "$config"
for service in mysql8 redis; do
  [[ $(docker inspect -f '{{if index .NetworkSettings.Networks "shared-services"}}{{.State.Running}}{{end}}' "$service") == true ]]
done
old=$(docker ps --format '{{.Names}} {{.Ports}}' | awk '/127[.]0[.]0[.]1:8000->8000\/tcp/ {print $1}')
case "$old" in
  ""|rengar-admin-python|rengar-admin-gin|rengar-admin-nestjs|rengar-admin-springboot) ;;
  *) echo "端口被其他服务占用，停止部署" >&2; exit 1 ;;
esac
run=(docker run -d --network shared-services --env-file "$config" -e API_HOST=0.0.0.0 -e API_PORT=8000 -e env=prod -e NODE_ENV=production)
check() {
  curl -fsS --max-time 6 -X POST "$1/captcha/generate" | python3 -c '
import json,sys
r=json.load(sys.stdin)
sys.exit(0 if r["code"]=="000000" and all(r["data"].get(k) for k in ("captchaId","backgroundImage","puzzleImage")) else 1)'
}
ready() {
  for i in {1..60}; do
    if check "$1" 2>/dev/null; then return 0; fi
    [[ $(docker inspect -f '{{.State.Running}}' "$2") == true ]] || return 1
    sleep 1
  done
  return 1
}
probe=$("${run[@]}" -p 127.0.0.1::8000 "$image")
trap 'docker rm -f "$probe" >/dev/null' EXIT
ready "http://$(docker port "$probe" 8000/tcp)" "$probe" || { echo '预检失败，原服务未切换' >&2; exit 1; }
docker rm -f "$probe" >/dev/null
trap - EXIT
backup=
new=
rollback() {
  trap - ERR INT TERM
  if [[ -n $new ]]; then docker rm -f "$new" >/dev/null; fi
  if [[ -n $backup ]]; then docker rename "$backup" "$name"; fi
  if [[ -n $old ]]; then
    docker start "$old" >/dev/null
    ready http://127.0.0.1:8000 "$old"
    echo "已恢复 $old" >&2
  fi
  exit 1
}
trap rollback ERR INT TERM
if [[ -n $old ]]; then docker stop "$old" >/dev/null; fi
if docker container inspect "$name" >/dev/null 2>&1; then
  [[ $(docker inspect -f '{{.State.Status}}' "$name") == exited ]]
  docker rename "$name" "$name-backup-$$"
  backup=$name-backup-$$
fi
new=$("${run[@]}" --restart unless-stopped --name "$name" -p 127.0.0.1:8000:8000 "$image")
ready http://127.0.0.1:8000 "$new"
check https://rengar-admin-api.rengarjs.cn
trap - ERR INT TERM
if [[ -n $backup && $old == "$name" ]]; then docker rm "$backup" >/dev/null; fi
echo "部署完成 $image"
REMOTE
