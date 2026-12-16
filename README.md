# 清徽雅韵 · 十二位古风女歌手 AI 逆向原创音乐播放器

基于 **Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui (`src/` 目录)** 构建的云端古风音乐播放器与工作流透明展示台。

## 核心技术链路

1. **无损曲库抽取与校验**：基于 `netease-lossless-oss-ingest` 拉取 12 位古风原创女歌手（银临、安九、檀烧、任然、刘珂矣、小时姑娘、赵方婧、蒋雪儿、司南、小爱的妈、Aki阿杰、HITA）各自 TOP 20 严格独唱原创无损 FLAC 与官方 LRC 歌词。
2. **纯文本 0→1 工作流逆向（`guofeng-song-craft`）**：本地 HTDemucs 离线声学拆解（调式、BPM、五声比例、10 段能量弧线与鼓伴比）→ 零改字呼吸气口拆行 → `compile_rh_workflow.py` Schema 门禁编译（严守 Doctrine Zero，零参考原曲注入）。
3. **云端生音与三关门禁评估**：调用 RunningHub `Suno-Custom-V6-Wild`（`maxMode="true"`，触发内容审校兜底时使用 `Mureka-O2`）生成全曲，经 `-14.0 LUFS / -1.0 dBTP` 静态线性响度对齐与 Gate 1/2/3 评估后转为 `320kbps` MP3，托管至 GitHub Releases。
4. **CI/CD 与部署**：GitHub Actions（`.github/workflows/deploy.yml`）自动执行 TypeScript 类型检查、ESLint 与 `next build`，并支持自动化构建部署至 Vercel。

## GitHub Actions 自动化部署配置

若需通过 GitHub Actions 触发 CLI 构建与部署，请在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 中配置：

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

## 本地开发

```bash
npm install
npm run dev
```
