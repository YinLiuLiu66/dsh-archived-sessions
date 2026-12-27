# Archived sessions

一个 DSH Web 插件：在左侧栏增加「已归档会话 / Archived sessions」入口，用来查看并永久删除已归档的会话。

打开左侧栏的「已归档会话」，页面会列出当前归档的会话、所属工作区、最后写入时间和占用空间。勾选一个或多个可销毁的会话，点「删除所选」，再在确认框中点「永久删除」。

## 安装

命令行：

```sh
dsh plugin --profile <name> add dsh-archived-sessions-plugin
```

图形界面：插件页 → 添加插件 → 填入 `dsh-archived-sessions-plugin` → 安装。

本地开发时也可以链接源码目录安装：`dsh plugin --profile <name> add ./dsh-archived-sessions`。

卸载：

```sh
dsh plugin --profile <name> remove dsh-archived-sessions-plugin
```

## 删除范围

- 该会话自己的 JSONL 日志目录（后台从 `ctx.sessionPersistence.stat()` 返回的 location 定位，不信任浏览器传来的路径）。
- `~/.dsh/storages/session_projcache/sessions/<id>.json` 投影缓存。
- 若存在 `~/.dsh/rewind-snapshots/<id>/`，一并清理 rewind 快照。
- 通过 WorkspaceRegistry 官方 API 清理：取消归档、取消置顶、从各工作区 detach。
- 仅被本次删除的会话使用、删除后不再被任何剩余会话引用的附件。先从目标会话完整事件日志收集 `attachmentId`，再读取所有剩余会话的完整事件日志（含归档、子智能体和 live 状态）；候选附件如果还被任一剩余会话引用就保留。任一剩余会话读取失败时，整次附件清理放弃，只删会话本身。

附件对象按内容寻址，可能被 fork、恢复的会话共用。被删除的附件对象包括 `~/.dsh/attachments/v1/objects/` 下的图片、`file-objects/` 下的文件对象和 `files/<sha>/` 下的文件名硬链接。这里只回收本次会话引用过的附件，不做全盘孤儿附件扫描；`cache/attachments/request-images` 这类可重建缓存和其他派生索引不直接改动。删除结果里的 `freedBytes` 会包含实际成功删除的附件字节。

顶部「全选可释放」是删除**当前所有状态为 ready 的可删会话**时的预估：会话数据（日志、投影缓存、rewind 快照）加上只被这些可删会话引用的附件。首屏先用已有信息立即显示会话数据，随后异步扫描附件引用并更新总值；扫描失败只显示「不含附件」的会话数据并明确标注。点开确认框时会针对所选会话重新扫描，确认框里的附件数量和大小才是本次会删除的；真正删除后返回的 `freedBytes` 也是实际成功删除的字节。

## 安全边界

- 只处理 WorkspaceRegistry 归档名单中的会话；删除请求会在 Host 端再次检查，不能通过伪造 session id 删除未归档会话。
- 运行中（`ctx.sessions` / `ctx.agents` 中存在）的会话拒绝删除。
- 删除前用 `lsof` 检查 `session.lock` 的打开者；被占用或无法判断时拒绝删除。此检查当前只支持 macOS / Linux。
- 只接受 `sessionPersistence.stat()` 返回的 JSONL 布局；路径形状不符、非 JSONL 后端或未知布局会拒绝，而不是猜测删除路径。
- 先经官方 WorkspaceRegistry API 清理引用，再删除日志目录；因此引用清理失败不会动日志文件。如果日志删除本身失败，会话可能已经不再归档，需要刷新并重新归档。
- 不注册模型工具；删除只能由界面操作。
- 日志文件是绕过 Session persistence 的删除接口移除的，不会自动触发 `session/disposed`，所以成功后插件会补发 DSH 的 `api-session/removed` Host 事件，让侧栏的旧会话行立即消失；否则在页面刷新前它可能作为「未分组」残留。

DSH 允许归档会话，但不保证卸载仍然加载在内存里的 Agent。只要当前 DSH 进程仍持有该会话的 `session.lock`，插件就会显示「已加载，需重启 DSH」并拒绝删除；重启 DSH 释放写句柄后再操作。投影缓存或 rewind 快照删除失败时，界面会给出警告，并且不会把这些剩余字节计入「已释放」。

## 兼容性

针对 DSH `0.4.0-rc.1` 开发。`engines.dsh` 限定在 `^0.4.0-rc.1`。删除依赖会话存储的 JSONL 目录布局（`session<.vN>.jsonl<.zstd>` 加上 `session.lock`）以及 rewind 插件的快照目录约定；升级 DSH 后需要重新验证。
