# 单机部署与交接

构建在 GitHub Actions 执行，德国源站仅运行 Caddy 及 Studio。仅展示时可将 `dist/` 内容放在任意域名根目录，保留目录层级，配置 404.html。站点使用根路径，不支持直接双击 HTML 或挂在子路径下。

## 首次安装

1. 准备专用 Debian / Ubuntu 主机、systemd、sudo、curl、flock、Caddy 2 及位于 `/usr/bin/node` 的 Node.js 24。预留 HTTPS、HTTP 和部署用 SSH。部署脚本不会改动防火墙。为官网及管理子域配置 DNS 和有效的源站证书。Cloudflare SSL/TLS 使用 Full (strict)，确认 Caddy 能续期。
2. 在 Cloudflare Access 创建覆盖整个管理子域（含所有路径）的自托管应用，仅允许维护者登录。记录团队签发者 URL 与应用 AUD。参考 [Access 令牌校验](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)。
3. 在项目根目录运行 `sudo bash deploy/install.sh leaftech.club studio.leaftech.club`，可换成自己的两个域名。脚本创建普通用户 leaftech 和部署目录，安装 systemd 单元，为该用户授权重启此单元，给现有 /etc/caddy/Caddyfile 添加 import。已有同名站点或用户时先检查冲突。此脚本只用于初始化或升级部署配置。
4. 以 root 填写 `/etc/leaftech.env`，参照 `.env.example`。URL 不带结尾斜杠。GH_TOKEN 使用仅限该仓库的 GitHub 细粒度令牌，Contents 读写，能向 main 直接提交。若仓库强制 PR，需另做 PR 发布流程，不要放宽既有保护。后台对每次请求验证 Access 签名、签发者、受众和有效期。
5. 在 leaftech 用户的 `~/.ssh/authorized_keys` 配置专用部署公钥，目录权限 700，文件 600。该账号能更新线上代码，应当像生产凭据一样保护。不要将私钥或令牌粘贴到聊天中。

## GitHub Actions

工作流 `.github/workflows/deploy.yml` 对 PR 执行构建和测试。仅 main 允许部署，默认关闭。先配置下列仓库设置。

| 类型 | 名称 | 内容 |
| --- | --- | --- |
| Secret | SSH_HOST | 直达源站的 SSH 主机名或 IP，端口 22 |
| Secret | SSH_KEY | 专用 Ed25519 部署私钥 |
| Secret | SSH_KNOWN_HOSTS | 经可信渠道核对的源站 SSH 主机公钥整行，主机名须与 SSH_HOST 一致 |
| Secret | CF_ZONE | 官网的 Zone ID |
| Secret | CF_TOKEN | 只允许该区域 Cache Purge 的 API 令牌 |
| Variable | SITE_ORIGIN | 官网地址，如 https://leaftech.club |
| Variable | CF_PURGE_ENABLED | 配置刷新权限后设为 true |
| Variable | DEPLOY_ENABLED | 准备上线后设为 true |

选择 main 手动运行 LeafTech 工作流完成首次发布。后续 main 推送自动构建，Studio 内容提交也走同一路径。构建失败不会切换版本。若刷新步骤失败，源站可能已经更新，需要核对源站并重新刷新受影响页面。

## Cloudflare 缓存

- 管理域名全站 Bypass cache，Access 覆盖整域名。不得对 Studio 使用公开缓存。Node 仅监听 127.0.0.1:3100。
- 公开域名启用 Cache Rules，让 GET / HEAD 的 HTML 也可缓存，遵循源站 Cache-Control，避免统一覆盖边缘 TTL。保持默认缓存键，路径必须区分。首页和 FAQ 的 s-maxage 为 1 天，文章 7 天，浏览器需重新验证。内容哈希资源缓存 1 年。旧文章查询链接通过静态页跳转。
- 部署前后比较 HTML，按 URL 刷新首页及变化和删除的页面。详见 [按文件刷新](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/)。从旧动态站切换时应额外清除旧页面和旧查询 URL 的缓存。
- 验收时从同一网络多次请求公开首页、文章、资源，核对 Cache-Control、CF-Cache-Status 和 Age。检查管理域名未登录时受到 Access 保护。实际命中率从流量统计观察。

## 回滚与迁移

`/opt/leaftech/current` 是指向 releases 内完整版本的符号链接。保留最近三个版本，切换后检查 Studio 响应，启动失败时尝试切回旧版本。确认日志可用 `sudo journalctl -u leaftech.service -n 60`。建议在首次对外开放前做一次演练。

紧急回滚时用 leaftech 用户执行以下命令，将末尾参数替换成已保留的完整提交 SHA，然后清理 CDN 对应页面。

```sh
cd /opt/leaftech
ls -dt releases/*
bash current/deploy/activate.sh <40位提交SHA>
```

回滚不会改写 Git 历史。随后在仓库 revert 问题提交，重新部署使 main 和服务器一致。两者不一致时 Studio 会拒绝发布。

迁移时备份 Git 仓库、`/opt/leaftech/shared/`（草稿与未发布媒体）、`/etc/leaftech.env` 及域名配置。新机重新初始化并恢复 shared 的 leaftech 所有权和 env 的 root 600 权限，更换 SSH 配置，重新部署 main，检查页面与 Access 后再切 DNS。定期核对磁盘和历史媒体，发布内容在公开仓库中可追溯，不要提交隐私资料。
