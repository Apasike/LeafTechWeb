# Cloudflare 部署和交接

公开站点和编辑器使用两个独立的 Workers 项目。只需静态网站时，部署 `dist/` 即可。无需自建服务器、KV、R2 或 D1。请使用免费计划，留意 Cloudflare 与 GitHub 免费额度的变化。

| 项目 | 默认域名 | 部署内容 |
| --- | --- | --- |
| leaftech-web | [公开站](https://leaftech-web.2115026342.workers.dev/) | `wrangler.jsonc` 只发布 `dist/` 静态资源 |
| leaftech-studio | [Studio](https://leaftech-studio.2115026342.workers.dev/studio/) | `wrangler.studio.jsonc` 先验证身份，再返回编辑器和处理发布 |

## 验收

使用 Node.js 24，在根目录执行 `npm ci`、`npm run build`、`npm test`、`npm run check:worker`。最后一项只打包，不上传。`npm run test:browser` 需要 Chrome。`npm start` 启动仅本机可用的编辑器。未配置 Access 时，线上 Studio 的所有路径均应返回 403。公开站中访问 /studio/ 应返回 404。

如需重新上传验收版，用 Cloudflare 官方 CLI 登录自己的账号，核对项目名称与账号后执行

```sh
npx wrangler deploy -c wrangler.jsonc
npx wrangler deploy -c wrangler.studio.jsonc
```

本地构建默认没有 GitHub 主分支的部署版本号，线上发布按钮不可用。手工部署只适用于验收。正式启用发布后请使用下方工作流，避免内容版本不匹配。

## 启用在线编辑

1. 在 Cloudflare 控制台为 `leaftech-studio` 的整个生产 workers.dev 地址启用 [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#manage-access-to-workersdev)。只允许指定维护者登录。不要给公开站启用相同限制。
2. 在 Studio Worker 的 Settings → Variables and Secrets 设置 `CF_ISSUER`（如 `https://团队名.cloudflareaccess.com`，无尾斜杠）和 `CF_AUD`（Access 应用的 Application Audience）。保存并部署。Worker 会验证 Access 签名、签发者、受众、有效期和用户标识。只设置这两项即可预览和编辑本机草稿。
3. 需要正式发布时再设置 Worker 加密 Secret `GH_TOKEN`。使用 GitHub 细粒度 token，仅授权 `Apasike/LeafTechWeb` 的 Contents 读写，设置有效期并安排轮换。若 main 强制 PR，应改用 PR 发布流程，不要降低分支保护。不要将凭据放入代码、聊天、客户端或变量文件中。
4. Studio 会比较构建所用的提交与远端 main 版本。仅在版本相同且来自 main 的正式构建时写入。发布只允许变更 `content/` 下的站点字段、文章、作品和引用图片。多次上传的图片按内容散列命名。草稿在当前浏览器 IndexedDB 内，清除网站数据、换浏览器或更换域名前请先备份文字和图片。

## 自动部署

确认本地改动可以推送并合入 main 后，在 GitHub 仓库的 Actions 设置中添加以下内容。

- Variable `CLOUDFLARE_ACCOUNT_ID` 为目标账户 ID。
- Secret `CLOUDFLARE_API_TOKEN` 为该账户 Workers Scripts 编辑权限的专用令牌，按需限制权限。此令牌和写 GitHub 的 GH_TOKEN 方向相反，不能互换。
- Variable `DEPLOY_ENABLED` 设为 `true` 才允许部署。默认只构建和测试。

首次可从 main 手动运行 LeafTech 工作流。PR 只测试，不发布。不必再接一套 Workers Builds。提交成功后等待 Actions 部署两个项目，刷新 Studio。先发官网、后发 Studio，若仅第二步失败，重跑最新工作流即可。回滚优先使用 Git revert 后重新构建，紧急情况可在 Cloudflare 分别回退两个项目到相同内容版本。

## DNSPod

目前使用默认域名，未改 DNS。直接将 DNSPod 的记录 CNAME 到 workers.dev 或另一个已接入 Cloudflare 的域名无法自动完成 HTTPS 绑定。若保留 DNSPod 做权威解析，使用支持外部 DNS 的 Pages 项目作为公开站，先在 Pages 添加 www 子域，再按提示将 DNSPod CNAME 指向项目的 pages.dev 域名，并调整工作流的公开站部署步骤。另一种做法是将目标域名的权威 DNS 迁至 Cloudflare 后绑定 Worker Custom Domain。两种方式都不需要转移域名注册商。

参考 [Pages 自定义域名](https://developers.cloudflare.com/pages/configuration/custom-domains/) 和 [Workers 自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)。
