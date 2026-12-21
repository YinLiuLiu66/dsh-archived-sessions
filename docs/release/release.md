# 发布

发布走 npm 公共包 + GitHub Actions Trusted Publishing（OIDC，不使用 `NPM_TOKEN`）：推送 `v<version>` tag 后，CI 校验 tag 与 `package.json` 一致、跑测试、发布带 Sigstore provenance 的包，并创建 GitHub Release。

## 一次性准备（只有第一次）

1. 在 GitHub 建仓库 `YinLiuLiu66/dsh-archived-sessions`（公开，`main` 分支），把本仓库推上去。
2. 本地首次发布。npm 只能给已存在的包配置 Trusted Publisher，所以首版要手工发布（这一版没有 provenance）：

   ```sh
   npm login
   npm publish --access public
   ```

   如果提示需要 OTP，按 CLI 给出的浏览器链接完成，或 `npm publish --access public --otp=<code>`。
3. 在 npmjs.com → 该包 → Settings → Trusted Publisher 添加：

   | 字段 | 值 |
   |---|---|
   | Provider | GitHub Actions |
   | Organization or user | `YinLiuLiu66` |
   | Repository | `dsh-archived-sessions`（GitHub 仓库名，不是 npm 包名） |
   | Workflow filename | `publish.yml` |
   | Environment | 留空 |
   | Allowed actions | 勾选 `npm publish` |

   也可以在 npm CLI ≥ 11.5.1 里执行：

   ```sh
   npm trust github dsh-archived-sessions-plugin \
     --repo YinLiuLiu66/dsh-archived-sessions --file publish.yml --allow-publish
   ```

4. 推上首版 tag（workflow 发现该版本已在 npm 上，会跳过发布，只补建 GitHub Release）：

   ```sh
   git push origin v0.1.0
   ```

## 之后的发布（CI 自动）

- 稳定版：`npm version patch`（或 `minor`）
- 预发布：`npm version prerelease --preid=alpha`
- 推提交和 tag：`git push origin main --tags`

CI 依次执行 `npm test` → tag/`package.json` 版本一致校验 → 版本已在 npm 上则跳过 → `npm publish --provenance` → 创建 GitHub Release。

npm dist-tag 由版本号推导：稳定版进 `latest`；预发布按预发布标识进 `alpha`、`rc` 等 dist-tag（`0.2.0-rc.1` → `rc`）。预发布永远不会占用 `latest`。

## DSH 兼容性

`engines.dsh` 是 DSH 的准入范围（当前为 `^0.3.0-rc.4`，对应 DSH 0.3.x）。要换 DSH 版本线时，同步改 `engines.dsh`，并在对应 DSH 版本上跑 `npm test`。

## 发布前本地检查

```sh
npm test
npm pack --dry-run
```

`npm pack --dry-run` 必须只列出运行所需文件：`index.js`、`client.js`、`lib/`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`README.md`、`package.json`、`LICENSE`。`docs/`、`test/`、`.github/` 等不进入 tarball。
