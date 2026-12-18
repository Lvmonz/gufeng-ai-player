# 清徽雅韵 · 古风女声原创音乐典藏馆

基于 **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui (`src/` 目录)** 构建的云端古风音乐播放器，收录十二位古风女歌手典藏独唱作品（银临、安九、檀烧、任然、刘珂矣、小时姑娘、赵方婧、蒋雪儿、司南、小爱的妈、Aki阿杰、HITA），支持多维筛选、时间轴同步歌词、账号登录与云端收藏。

## 技术栈

- **前端框架**：Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui
- **身份认证与数据库**：Better Auth + Neon Postgres（支持用户名 + 密码 + 邮箱注册登录与邮箱找回密码）
- **音频托管与交付**：GitHub Releases + `320kbps MP3`
- **CI/CD 与部署**：GitHub Actions（`.github/workflows/deploy.yml`）自动执行 TypeScript 类型检查、ESLint 与 `next build`，并部署至 Vercel。

## 本地开发

```bash
npm install
npm run dev
```
