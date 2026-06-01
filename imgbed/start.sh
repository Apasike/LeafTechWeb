#!/bin/bash
# ImgBed 图床服务启动脚本
# 用法: ./start.sh [--port 3001] [--key your-api-key]

cd "$(dirname "$0")"

# 默认端口
PORT=${IMGBED_PORT:-3001}

# 解析参数
while [[ $# -gt 0 ]]; do
  case $1 in
    --port) PORT="$2"; shift 2 ;;
    --key) export IMGBED_API_KEY="$2"; shift 2 ;;
    *) echo "未知参数: $1"; exit 1 ;;
  esac
done

export IMGBED_PORT=$PORT

echo "=========================================="
echo "  ImgBed 图床服务"
echo "=========================================="
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
  echo "❌ 未找到 Node.js，请先安装 Node.js 16+"
  echo "   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -"
  echo "   sudo apt-get install -y nodejs"
  exit 1
fi

NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VER" -lt 16 ]; then
  echo "❌ Node.js 版本过低 ($(node -v))，需要 16+"
  exit 1
fi

echo "✅ Node.js $(node -v)"

# 启动
echo ""
node server/index.js
