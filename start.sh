#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")"

PORT="${PORT:-3000}"
LEAFTECH_DATA_DIR="${LEAFTECH_DATA_DIR:-$(pwd)/data}"

mkdir -p "$LEAFTECH_DATA_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 18 或更高版本。"
  exit 1
fi

export PORT
export LEAFTECH_DATA_DIR

echo "叶子科技官网启动中..."
echo "访问地址: http://localhost:$PORT"
echo "数据目录: $LEAFTECH_DATA_DIR"
echo ""

exec node server/index.js
