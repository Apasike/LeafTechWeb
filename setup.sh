#!/bin/bash
# ============================================
#  服务器初始化脚本（首次部署时运行一次）
#  用法: ./setup.sh [--repo git@github.com:user/leaftech.git]
# ============================================
set -e

REPO_LEAFTECH="${1:-}"
REPO_IMGBED="${2:-}"
DEPLOY_DIR="${DEPLOY_DIR:-$HOME}"

echo "=========================================="
echo "  服务器初始化"
echo "=========================================="
echo ""

# ---- 检查 Node.js ----
if ! command -v node &> /dev/null; then
  echo "📦 安装 Node.js 20.x..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "✅ Node.js $(node -v)"

# ---- 安装 PM2 ----
if ! command -v pm2 &> /dev/null; then
  echo "📦 安装 PM2..."
  sudo npm install -g pm2
  pm2 startup
fi
echo "✅ PM2 已就绪"

# ---- 克隆项目 ----
if [ -n "$REPO_LEAFTECH" ]; then
  echo ""
  echo "📥 克隆 leaftech..."
  if [ -d "$DEPLOY_DIR/leaftech/.git" ]; then
    echo "   目录已存在，跳过克隆"
  else
    git clone "$REPO_LEAFTECH" "$DEPLOY_DIR/leaftech"
  fi
  cd "$DEPLOY_DIR/leaftech"
  mkdir -p data uploads
  chmod +x deploy.sh start.sh 2>/dev/null || true
  echo "✅ leaftech 就绪"
fi

if [ -n "$REPO_IMGBED" ]; then
  echo ""
  echo "📥 克隆 imgbed..."
  if [ -d "$DEPLOY_DIR/imgbed/.git" ]; then
    echo "   目录已存在，跳过克隆"
  else
    git clone "$REPO_IMGBED" "$DEPLOY_DIR/imgbed"
  fi
  cd "$DEPLOY_DIR/imgbed"
  mkdir -p data/uploads
  chmod +x deploy.sh start.sh
  echo "✅ imgbed 就绪"
fi

# ---- 创建 systemd 服务（可选） ----
echo ""
echo "=========================================="
echo "  初始化完成！"
echo "=========================================="
echo ""
echo "下一步："
echo "  1. 进入项目目录: cd $DEPLOY_DIR/leaftech"
echo "  2. 启动服务:     pm2 start server/index.js --name leaftech"
echo "  3. 保存进程列表:  pm2 save"
echo ""
if [ -n "$REPO_IMGBED" ]; then
  echo "  4. 启动图床:     cd $DEPLOY_DIR/imgbed"
  echo "  5. 启动服务:     pm2 start server/index.js --name imgbed"
  echo "  6. 保存进程列表:  pm2 save"
  echo ""
fi
echo "以后更新代码只需运行:"
echo "  ./deploy.sh"
echo ""
