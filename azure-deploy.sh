#!/bin/bash
# ============================================
#  LeafTech 一键部署脚本 (Azure Ubuntu)
#  用法: 在服务器上运行 bash azure-deploy.sh
# ============================================
set -e

REPO_URL="https://github.com/Apasike/LeafTechWeb.git"
DOMAIN="leaftech.club"
DEPLOY_DIR="$HOME/leaftech"

echo "=========================================="
echo "  LeafTech 部署到 Azure"
echo "  域名: $DOMAIN"
echo "=========================================="
echo ""

# ---- 1. 系统更新 ----
echo "📦 更新系统包..."
sudo apt-get update -y
sudo apt-get upgrade -y

# ---- 2. 安装 Node.js 20.x ----
if ! command -v node &> /dev/null; then
  echo "📦 安装 Node.js 20.x..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "✅ Node.js $(node -v)"

# ---- 3. 安装 PM2 ----
if ! command -v pm2 &> /dev/null; then
  echo "📦 安装 PM2..."
  sudo npm install -g pm2
fi
echo "✅ PM2 已就绪"

# ---- 4. 安装 Nginx ----
if ! command -v nginx &> /dev/null; then
  echo "📦 安装 Nginx..."
  sudo apt-get install -y nginx
fi
echo "✅ Nginx 已就绪"

# ---- 5. 安装 Git（如果没有）----
if ! command -v git &> /dev/null; then
  sudo apt-get install -y git
fi

# ---- 6. 克隆代码 ----
echo ""
echo "📥 克隆项目..."
if [ -d "$DEPLOY_DIR/.git" ]; then
  echo "   目录已存在，拉取最新代码..."
  cd "$DEPLOY_DIR"
  git fetch origin main
  git reset --hard origin/main
else
  git clone "$REPO_URL" "$DEPLOY_DIR"
  cd "$DEPLOY_DIR"
fi

# ---- 7. 创建数据目录 ----
mkdir -p data uploads
chmod +x deploy.sh start.sh 2>/dev/null || true
echo "✅ 代码就绪"

# ---- 8. 启动 Node.js 服务 ----
echo ""
echo "🚀 启动服务..."
pm2 delete leaftech 2>/dev/null || true
PORT=3000 pm2 start server/index.js --name leaftech
pm2 save
echo "✅ 服务已启动"

# ---- 9. 配置 PM2 开机自启 ----
pm2 startup systemd -u $USER --hp $HOME 2>/dev/null || true
pm2 save
echo "✅ 开机自启已配置"

# ---- 10. 配置 Nginx ----
echo ""
echo "🔧 配置 Nginx..."
sudo tee /etc/nginx/sites-available/leaftech > /dev/null << 'EOF'
server {
    listen 80;
    server_name leaftech.club www.leaftech.club;

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

# 启用站点
sudo ln -sf /etc/nginx/sites-available/leaftech /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# 测试并重启 Nginx
sudo nginx -t
sudo systemctl restart nginx
sudo systemctl enable nginx
echo "✅ Nginx 配置完成"

# ---- 11. 配置防火墙 ----
echo ""
echo "🔥 配置防火墙..."
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
echo "✅ 防火墙已配置"

# ---- 12. 安装 Certbot (Let's Encrypt SSL) ----
echo ""
echo "🔒 安装 SSL 证书工具..."
sudo apt-get install -y certbot python3-certbot-nginx

echo ""
echo "=========================================="
echo "  ✅ 部署基本完成！"
echo "=========================================="
echo ""
echo "下一步："
echo "  1. 确保域名 $DOMAIN 的 DNS A 记录指向服务器 IP"
echo "  2. DNS 生效后，运行以下命令获取 SSL 证书："
echo ""
echo "     sudo certbot --nginx -d $DOMAIN -d www.$DOMAIN"
echo ""
echo "  3. 测试访问: http://$DOMAIN"
echo ""
echo "常用命令："
echo "  pm2 list              # 查看服务状态"
echo "  pm2 logs leaftech     # 查看日志"
echo "  pm2 restart leaftech  # 重启服务"
echo "  cd ~/leaftech && ./deploy.sh  # 更新代码"
echo ""
