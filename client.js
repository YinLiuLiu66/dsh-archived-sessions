/**
 * Browser half of dsh-archived-sessions-plugin.
 *
 * It contributes two live seats: a sidebar entry (sidebar.panellist) and the
 * matching root-scoped main panel. The page itself is a plain React component
 * built through React.createElement so no client build step is required.
 */

window.__ModuleLoader__.load({
  id: 'dsh-archived-sessions-plugin',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useRef, useState } = React

    const NS = 'archived-sessions'
    const PANEL_ID = 'archived-sessions'
    const API_BASE = '/api/archived-sessions'

    const TEXT = {
      zh: {
        navLabel: '已归档会话',
        pageTitle: '已归档会话',
        pageDescription: '查看已归档会话占用的空间，并永久删除不再需要的会话日志；只被这些会话引用的附件也会一并清理。',
        summaryLabel: '已归档会话统计',
        listLabel: '已归档会话列表',
        summaryArchived: '已归档',
        summaryReclaimable: '全选可释放',
        summaryCalculatingAttachments: '正在计算可回收附件…',
        summaryAttachmentBreakdown: '会话数据 {base} · 可回收附件 {attachments}（{count} 个）',
        summaryNoAttachments: '会话数据 {base} · 没有可额外回收的附件',
        summaryAttachmentCalcFailed: '附件引用统计失败；以上数值只包含会话数据 {base}，不含附件。',
        searchPlaceholder: '搜索标题或工作区',
        searchLabel: '搜索已归档会话',
        refresh: '刷新',
        deleteSelected: '删除所选',
        deleteSelectedCount: '删除所选（{count}）',
        loading: '正在读取已归档会话…',
        emptyTitle: '没有已归档的会话',
        emptyDescription: '归档后的会话会出现在这里。',
        noMatchesTitle: '没有匹配的会话',
        noMatchesDescription: '换个关键词试试。',
        clearSearch: '清除搜索',
        colSession: '会话',
        colWorkspace: '工作区',
        colLastWrite: '最后写入',
        colSize: '大小',
        untitled: '未命名会话',
        ungrouped: '未分组',
        selectAll: '选择当前列表里全部可删除的会话',
        selectRow: '选择会话：{title}',
        deleteRow: '删除',
        deleteRowLabel: '删除会话：{title}',
        blockedLive: '正在使用中',
        blockedLoaded: '已加载，需重启 DSH',
        blockedLocked: '被其他窗口占用',
        blockedUnknown: '无法确认占用状态',
        blockedMissing: '日志文件不存在',
        blockedUnsupported: '存储格式不受支持',
        blockedStatFailed: '无法读取会话信息',
        blockedInternal: '无法读取这一行',
        loadFailed: '读取已归档会话失败：{message}',
        retry: '重试',
        dismiss: '关闭',
        noticeDeleted: '已删除 {count} 个会话，释放 {size}。',
        noticeDeletedWithAttachments: '已删除 {count} 个会话，清理了 {attachments} 个不再被其他会话引用的附件；共释放 {size}。',
        noticePartial: '已删除 {ok} 个，{failed} 个未删除：{message}',
        deleteFailed: '删除失败：{message}',
        confirmTitleFor: '永久删除「{title}」？',
        confirmTitleMany: '永久删除 {count} 个会话？',
        confirmBody: '将删除完整会话日志、投影缓存和 rewind 快照，并从工作区和归档列表中移除引用；仅被所选会话引用的附件会一并删除，仍被其他会话引用的附件会保留。',
        confirmWarning: '此操作无法撤销。仍被其他会话引用的附件会被保留。',
        attachmentPreviewLoading: '正在统计仅被所选会话引用的附件…',
        attachmentPreviewSome: '另有 {count} 个仅被所选会话引用的附件会一并删除（约 {size}）。',
        attachmentPreviewNone: '没有需要额外删除的未共享附件。',
        attachmentPreviewFailed: '无法确认附件引用；确认后只会删除会话本身，附件会保留。',
        cancel: '取消',
        confirmDelete: '永久删除',
        confirmBusy: '正在删除…',
        selectedCount: '已选 {count} 个',
        sizeBreakdown: '日志 {log} · 投影缓存 {cache} · rewind 快照 {rewind}',
        errNotArchived: '会话已不再归档，未执行删除。',
        errLive: '这个会话正在使用中，未执行删除。',
        errLoaded: '这个会话仍被当前 DSH 进程加载并占用。请重启 DSH 后再试。',
        errLocked: '这个会话仍被其他窗口或进程占用，未执行删除。',
        errLockUnknown: '无法确认这个会话是否被占用，为安全起见未执行删除。',
        errMissing: '找不到这个会话的本地日志，未执行删除。',
        errUnsupported: '当前会话存储格式不受此插件支持，未执行删除。',
        errStat: '读取会话信息失败，未执行删除。',
        errReference: '清理归档引用失败，会话日志未删除。',
        errDelete: '删除会话日志失败。',
        errNetwork: '无法连接到 DSH 服务。',
        errUnknown: '操作失败，请稍后重试。',
        errRegistry: '读取归档列表失败，请稍后重试。',
        errBadRequest: '请求无效，请刷新页面后重试。',
        partialCleanupWarning: '部分关联文件或未共享附件未能清理，可能仍占用空间。',
        loadedHint: '有 {count} 个会话仍被当前 DSH 进程加载并占用写入锁，暂不可删除；重启 DSH 后再试。',
        footnote: '可释放 = 删除当前所有可删除会话时预计释放的空间，包含会话数据和不再被其他会话引用的附件；具体所选会话的清理内容以确认框为准。',
      },
      en: {
        navLabel: 'Archived sessions',
        pageTitle: 'Archived sessions',
        pageDescription: 'See how much space archived sessions occupy and permanently delete logs you no longer need. Attachments referenced only by those sessions are removed too.',
        summaryLabel: 'Archived session totals',
        listLabel: 'Archived session list',
        summaryArchived: 'Archived',
        summaryReclaimable: 'Delete all: reclaimable',
        summaryCalculatingAttachments: 'Calculating reclaimable attachments…',
        summaryAttachmentBreakdown: 'Session data {base} · reclaimable attachments {attachments} ({count})',
        summaryNoAttachments: 'Session data {base} · no extra attachments to reclaim',
        summaryAttachmentCalcFailed: 'Attachment references could not be counted; the value above includes session data only ({base}), not attachments.',
        searchPlaceholder: 'Search titles or workspaces',
        searchLabel: 'Search archived sessions',
        refresh: 'Refresh',
        deleteSelected: 'Delete selected',
        deleteSelectedCount: 'Delete selected ({count})',
        loading: 'Loading archived sessions…',
        emptyTitle: 'No archived sessions',
        emptyDescription: 'Sessions you archive will appear here.',
        noMatchesTitle: 'No matching sessions',
        noMatchesDescription: 'Try a different search.',
        clearSearch: 'Clear search',
        colSession: 'Session',
        colWorkspace: 'Workspace',
        colLastWrite: 'Last write',
        colSize: 'Size',
        untitled: 'Untitled session',
        ungrouped: 'Ungrouped',
        selectAll: 'Select all deletable sessions in the current list',
        selectRow: 'Select session: {title}',
        deleteRow: 'Delete',
        deleteRowLabel: 'Delete session: {title}',
        blockedLive: 'In use',
        blockedLoaded: 'Loaded in DSH; restart required',
        blockedLocked: 'Open in another window',
        blockedUnknown: 'Lock state unknown',
        blockedMissing: 'Log file not found',
        blockedUnsupported: 'Unsupported storage',
        blockedStatFailed: 'Cannot read session',
        blockedInternal: 'Cannot read this row',
        loadFailed: 'Could not load archived sessions: {message}',
        retry: 'Retry',
        dismiss: 'Dismiss',
        noticeDeleted: 'Deleted {count} session(s), freeing {size}.',
        noticeDeletedWithAttachments: 'Deleted {count} session(s) and removed {attachments} attachment(s) no longer referenced by any other session; freed {size}.',
        noticePartial: 'Deleted {ok}; {failed} were not deleted: {message}',
        deleteFailed: 'Delete failed: {message}',
        confirmTitleFor: 'Permanently delete “{title}”?',
        confirmTitleMany: 'Permanently delete {count} sessions?',
        confirmBody: 'This deletes the full session log, projection cache, and rewind snapshots, and removes references from workspaces and the archive. Attachments referenced only by the selected session(s) are removed too; attachments still referenced by another session are kept.',
        confirmWarning: 'This cannot be undone. Attachments still used by other sessions are kept.',
        attachmentPreviewLoading: 'Checking which attachments only the selected sessions reference…',
        attachmentPreviewSome: 'Also deletes {count} attachment(s) referenced only by the selected sessions (about {size}).',
        attachmentPreviewNone: 'No unshared attachments need to be removed.',
        attachmentPreviewFailed: 'Could not verify attachment references. Only the session itself will be deleted and its attachments will be kept.',
        cancel: 'Cancel',
        confirmDelete: 'Delete permanently',
        confirmBusy: 'Deleting…',
        selectedCount: '{count} selected',
        sizeBreakdown: 'Log {log} · Projection cache {cache} · Rewind snapshots {rewind}',
        errNotArchived: 'The session is no longer archived. Nothing was deleted.',
        errLive: 'This session is in use. Nothing was deleted.',
        errLoaded: 'This session is still loaded by the DSH process. Restart DSH and try again.',
        errLocked: 'Another window or process is still using this session. Nothing was deleted.',
        errLockUnknown: "The plugin can't confirm the lock state, so it did not delete the session.",
        errMissing: 'The local log for this session could not be found. Nothing was deleted.',
        errUnsupported: "This session's storage layout is not supported by the plugin. Nothing was deleted.",
        errStat: 'Could not read the session. Nothing was deleted.',
        errReference: 'Could not clear the archive references. The session log was not deleted.',
        errDelete: 'Could not delete the session log.',
        errNetwork: 'Could not reach the DSH service.',
        errUnknown: 'Something went wrong. Try again.',
        errRegistry: 'Could not read the archive list. Try again.',
        errBadRequest: 'The request was invalid. Refresh the page and try again.',
        partialCleanupWarning: 'Some related files or unshared attachments could not be removed and may still use disk space.',
        loadedHint: '{count} session(s) are still loaded by the DSH process and hold a write lock. Restart DSH and try again.',
        footnote: 'Reclaimable = the space a full delete of all currently deletable sessions is expected to free, including session data and attachments no longer referenced by any other session. The confirmation dialog shows what the selected sessions will remove.',
      },
    }

    const ERROR_KEYS = {
      NOT_ARCHIVED: 'errNotArchived',
      SESSION_LIVE: 'errLive',
      SESSION_LOADED: 'errLoaded',
      LOCKED: 'errLocked',
      LOCK_CHECK_UNAVAILABLE: 'errLockUnknown',
      MISSING_LOG: 'errMissing',
      UNSUPPORTED_LAYOUT: 'errUnsupported',
      STAT_FAILED: 'errStat',
      REFERENCE_CLEANUP_FAILED: 'errReference',
      DELETE_FAILED: 'errDelete',
      NETWORK: 'errNetwork',
      BAD_RESPONSE: 'errNetwork',
      REGISTRY_UNAVAILABLE: 'errRegistry',
      BAD_REQUEST: 'errBadRequest',
      INVALID_ID: 'errBadRequest',
    }

    const REASON_KEYS = {
      live: 'blockedLive',
      loaded: 'blockedLoaded',
      locked: 'blockedLocked',
      'lock-check-unavailable': 'blockedUnknown',
      missing: 'blockedMissing',
      'unsupported-layout': 'blockedUnsupported',
      'stat-failed': 'blockedStatFailed',
      internal: 'blockedInternal',
    }

    function formatBytes(value) {
      const number = Number(value)
      if (!Number.isFinite(number) || number <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB']
      let size = number
      let unit = 0
      while (size >= 1024 && unit < units.length - 1) {
        size /= 1024
        unit += 1
      }
      const digits = unit === 0 ? 0 : size >= 100 ? 0 : size >= 10 ? 1 : 2
      return `${size.toFixed(digits).replace(/\.0+$/, '')} ${units[unit]}`
    }

    function formatTime(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      try {
        return new Intl.DateTimeFormat(undefined, {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(value))
      } catch {
        return '—'
      }
    }

    function errorText(t, error) {
      const key = ERROR_KEYS[error?.code]
      if (key !== undefined) return t(key)
      return t('errUnknown')
    }

    async function callApi(endpoint, payload) {
      let response
      try {
        response = await fetch(`${API_BASE}/${endpoint}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify(payload ?? {}),
        })
      } catch (error) {
        const network = new Error(String(error?.message || error))
        network.code = 'NETWORK'
        throw network
      }

      let body
      try {
        body = await response.json()
      } catch (error) {
        const bad = new Error(String(error?.message || error))
        bad.code = 'BAD_RESPONSE'
        throw bad
      }
      if (!body || body.ok !== true) {
        const failure = new Error(String(body?.error?.message || 'request failed'))
        failure.code = String(body?.error?.code || 'UNKNOWN')
        failure.details = body?.error?.details
        throw failure
      }
      return body.data
    }

    function SearchIcon() {
      return h(
        'svg',
        {
          className: 'as-search__icon',
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
        },
        h('circle', { cx: 10.8, cy: 10.8, r: 6.2 }),
        h('path', { d: 'm15.6 15.6 4.1 4.1' }),
      )
    }

    function TrashIcon() {
      return h(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4.8 7.4h14.4' }),
        h('path', { d: 'M9.4 7.4V5.6h5.2v1.8' }),
        h('path', { d: 'm6.7 7.4.8 11.1h9l.8-11.1' }),
        h('path', { d: 'M10.2 10.7v4.9M13.8 10.7v4.9' }),
      )
    }

    function CloseIcon() {
      return h(
        'svg',
        {
          width: 14,
          height: 14,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'm6 6 12 12M18 6 6 18' }),
      )
    }

    function SidebarIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 18
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M4 5.5h16v4H4z' }),
        h('path', { d: 'M5.6 9.5v8.3A1.2 1.2 0 0 0 6.8 19h10.4a1.2 1.2 0 0 0 1.2-1.2V9.5' }),
        h('path', { d: 'M9.3 13.5h5.4' }),
      )
    }

    function ConfirmDialog(props) {
      const { rows, t, busy, onCancel, onConfirm, Portal, attachmentMessage } = props
      const dialogRef = useRef(null)
      const cancelRef = useRef(null)
      const previouslyFocused = useRef(null)

      useEffect(() => {
        previouslyFocused.current = document.activeElement
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        cancelRef.current?.focus?.()
        return () => {
          document.body.style.overflow = previousOverflow
          const previous = previouslyFocused.current
          if (previous && previous.isConnected) previous.focus?.()
        }
      }, [])

      const onKeyDown = useCallback(
        (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            if (!busy) onCancel()
            return
          }
          if (event.key !== 'Tab') return
          const focusable = dialogRef.current?.querySelectorAll(
            'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
          )
          if (!focusable || focusable.length === 0) {
            event.preventDefault()
            dialogRef.current?.focus?.()
            return
          }
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
          }
        },
        [busy, onCancel],
      )

      const layer = h(
        'div',
        {
          className: 'as-modal-layer',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && !busy) onCancel()
          },
        },
        h(
          'div',
          {
            ref: dialogRef,
            className: 'as-modal',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'as-confirm-title',
            'aria-describedby': 'as-confirm-desc as-confirm-warning',
            tabIndex: -1,
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'h2',
            { id: 'as-confirm-title', className: 'as-modal__title' },
            rows.length === 1
              ? t('confirmTitleFor', { title: rows[0].title || t('untitled') })
              : t('confirmTitleMany', { count: rows.length }),
          ),
          h('p', { id: 'as-confirm-desc', className: 'as-modal__desc' }, t('confirmBody')),
          h(
            'ul',
            { className: 'as-modal__list', 'aria-label': t('listLabel'), tabIndex: 0 },
            rows.map((row) =>
              h(
                'li',
                { key: row.id, className: 'as-modal__item' },
                h(
                  'div',
                  { className: 'as-modal__row' },
                  h('span', { className: 'as-modal__name' }, row.title || t('untitled')),
                  h('span', { className: 'as-modal__size' }, formatBytes(row.totalBytes)),
                ),
                h(
                  'span',
                  { className: 'as-modal__meta' },
                  `${row.workspace?.title || t('ungrouped')} · ${formatTime(row.modifiedAt)}`,
                ),
              ),
            ),
          ),
          attachmentMessage === null
            ? null
            : h('p', { className: 'as-modal__attachments', role: 'status' }, attachmentMessage),
          h('p', { id: 'as-confirm-warning', className: 'as-modal__warning' }, t('confirmWarning')),
          h(
            'div',
            { className: 'as-modal__actions' },
            h(
              'button',
              {
                ref: cancelRef,
                type: 'button',
                className: 'as-button',
                disabled: busy,
                onClick: onCancel,
              },
              t('cancel'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'as-button as-button--danger',
                'aria-busy': busy || undefined,
                disabled: busy,
                onClick: onConfirm,
              },
              busy ? t('confirmBusy') : t('confirmDelete'),
            ),
          ),
        ),
      )

      if (Portal) {
        return h(Portal, { onKeyDown }, layer)
      }
      return h('div', { onKeyDown }, layer)
    }

    function Page(props) {
      const t = props.t
      const Portal = typeof props.useDocumentPortal === 'function' ? props.useDocumentPortal() : null
      const [state, setState] = useState({ loading: true, rows: null, error: null })
      const [revision, setRevision] = useState(0)
      const [query, setQuery] = useState('')
      const [selected, setSelected] = useState(() => new Set())
      const [dialog, setDialog] = useState(null)
      const [attachmentPreview, setAttachmentPreview] = useState(null)
      const [allSelectPreview, setAllSelectPreview] = useState(null)
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState(null)
      const selectAllRef = useRef(null)
      const headingRef = useRef(null)
      const attachmentPreviewSequence = useRef(0)

      useEffect(() => {
        let cancelled = false
        setState((previous) => ({ ...previous, loading: true, error: null }))
        callApi('list', {})
          .then((data) => {
            if (cancelled) return
            const nextRows = Array.isArray(data?.rows) ? data.rows : []
            setState({ loading: false, rows: nextRows, error: null })
            setSelected((previous) => {
              const next = new Set()
              for (const id of previous) {
                if (nextRows.some((row) => row.id === id && row.state === 'ready')) next.add(id)
              }
              return next
            })
            const readyIds = nextRows.filter((row) => row.state === 'ready').map((row) => row.id)
            if (readyIds.length === 0) {
              setAllSelectPreview({ loading: false, attachmentCount: 0, attachmentBytes: 0 })
            } else {
              setAllSelectPreview({ loading: true })
              callApi('attachment-preview', { sessionIds: readyIds })
                .then((preview) => {
                  if (cancelled) return
                  setAllSelectPreview({
                    loading: false,
                    attachmentCount: Number(preview?.attachmentCount) || 0,
                    attachmentBytes: Number(preview?.attachmentBytes) || 0,
                  })
                })
                .catch(() => {
                  if (!cancelled) setAllSelectPreview({ loading: false, failed: true })
                })
            }
          })
          .catch((error) => {
            if (!cancelled) setState((previous) => ({ ...previous, loading: false, error }))
          })
        return () => {
          cancelled = true
        }
      }, [revision])

      const rows = state.rows ?? []
      const normalizedQuery = query.trim().toLowerCase()
      const visibleRows = normalizedQuery.length === 0
        ? rows
        : rows.filter((row) => {
            const title = String(row.title || t('untitled')).toLowerCase()
            const workspace = String(row.workspace?.title || '').toLowerCase()
            return title.includes(normalizedQuery) || workspace.includes(normalizedQuery)
          })
      const readyRows = rows.filter((row) => row.state === 'ready')
      const visibleReadyRows = visibleRows.filter((row) => row.state === 'ready')
      const selectedReadyRows = visibleReadyRows.filter((row) => selected.has(row.id))
      const canSelectAll = visibleReadyRows.length > 0
      const allSelected = canSelectAll && visibleReadyRows.every((row) => selected.has(row.id))
      const someSelected = visibleReadyRows.some((row) => selected.has(row.id))
      const reclaimableBytes = readyRows.reduce((sum, row) => sum + (row.totalBytes || 0), 0)
      const allSelectAttachmentsReady = allSelectPreview !== null
        && allSelectPreview.loading === false
        && allSelectPreview.failed !== true
      const reclaimableIncludingAttachments = reclaimableBytes
        + (allSelectAttachmentsReady ? (allSelectPreview.attachmentBytes || 0) : 0)
      const loadedCount = rows.filter((row) => row.reason === 'loaded').length

      useEffect(() => {
        if (selectAllRef.current) {
          selectAllRef.current.indeterminate = someSelected && !allSelected
        }
      }, [someSelected, allSelected, visibleRows.length])

      const toggleRow = (id) => {
        setSelected((previous) => {
          const next = new Set(previous)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      const updateQuery = (value) => {
        if (value === query) return
        setQuery(value)
        // A selection made under a previous filter must never be submitted
        // invisibly after the filter changes. Clear it whenever the query
        // changes; a fresh search starts with a fresh, visible selection.
        setSelected((previous) => (previous.size === 0 ? previous : new Set()))
      }

      const toggleAll = () => {
        setSelected((previous) => {
          const next = new Set(previous)
          for (const row of visibleReadyRows) {
            if (allSelected) next.delete(row.id)
            else next.add(row.id)
          }
          return next
        })
      }

      const openConfirm = (ids) => {
        const candidates = ids
          .map((id) => rows.find((row) => row.id === id))
          .filter((row) => row !== undefined && row.state === 'ready')
        if (candidates.length === 0) return
        const sequence = attachmentPreviewSequence.current + 1
        attachmentPreviewSequence.current = sequence
        setDialog(candidates)
        setAttachmentPreview({ loading: true })
        callApi('attachment-preview', { sessionIds: candidates.map((row) => row.id) })
          .then((data) => {
            if (attachmentPreviewSequence.current !== sequence) return
            setAttachmentPreview({
              loading: false,
              attachmentCount: Number(data?.attachmentCount) || 0,
              attachmentBytes: Number(data?.attachmentBytes) || 0,
            })
          })
          .catch(() => {
            if (attachmentPreviewSequence.current === sequence) {
              setAttachmentPreview({ loading: false, failed: true })
            }
          })
      }

      const runDelete = async () => {
        if (dialog === null || busy) return
        const targets = dialog
        setBusy(true)
        const failed = []
        let deletedCount = 0
        let freedBytes = 0
        let hadWarnings = false
        let removedAttachments = 0

        for (const target of targets) {
          try {
            const result = await callApi('delete', { sessionId: target.id })
            deletedCount += 1
            freedBytes += Number(result?.freedBytes) || 0
            removedAttachments += Number(result?.attachments?.removed) || 0
            if (Array.isArray(result?.warnings) && result.warnings.length > 0) hadWarnings = true
            setSelected((previous) => {
              if (!previous.has(target.id)) return previous
              const next = new Set(previous)
              next.delete(target.id)
              return next
            })
            setState((previous) => ({
              ...previous,
              rows: (previous.rows ?? []).filter((row) => row.id !== target.id),
            }))
          } catch (error) {
            failed.push(errorText(t, error))
          }
        }

        setBusy(false)
        setDialog(null)
        attachmentPreviewSequence.current += 1
        setAttachmentPreview(null)
        setRevision((previous) => previous + 1)
        if (deletedCount > 0) {
          // A successful single-row delete removes the button that opened the
          // dialog, so the dialog's normal focus restoration has no target.
          // Put keyboard focus on the stable page heading instead.
          window.requestAnimationFrame(() => {
            if (headingRef.current) headingRef.current.focus({ preventScroll: false })
          })
        }
        const warningSuffix = hadWarnings ? ` ${t('partialCleanupWarning')}` : ''
        if (failed.length === 0) {
          setNotice({
            tone: hadWarnings ? 'warning' : 'success',
            text: t(removedAttachments > 0 ? 'noticeDeletedWithAttachments' : 'noticeDeleted', {
              count: deletedCount,
              attachments: removedAttachments,
              size: formatBytes(freedBytes),
            }) + warningSuffix,
          })
        } else if (deletedCount === 0) {
          setNotice({ tone: 'error', text: t('deleteFailed', { message: failed[0] }) })
        } else {
          setNotice({
            tone: 'error',
            text: t('noticePartial', {
              ok: deletedCount,
              failed: failed.length,
              message: failed[0],
            }) + warningSuffix,
          })
        }
      }

      const statValue = state.rows === null ? '—' : String(rows.length)
      const headCheckbox = h('input', {
        ref: selectAllRef,
        type: 'checkbox',
        className: 'as-checkbox',
        checked: allSelected,
        disabled: !canSelectAll || busy,
        onChange: toggleAll,
        'aria-label': t('selectAll'),
      })

      const rowNodes = visibleRows.map((row) => {
        const isReady = row.state === 'ready'
        const checked = isReady && selected.has(row.id)
        const displayTitle = row.title || t('untitled')
        const reasonKey = REASON_KEYS[row.reason] || REASON_KEYS.internal
        const reasonText = isReady ? null : t(reasonKey)
        const workspaceTitle = row.workspace?.title || t('ungrouped')
        return h(
          'li',
          { key: row.id, className: 'as-row', 'data-ready': String(isReady) },
          h('input', {
            type: 'checkbox',
            className: 'as-checkbox',
            checked,
            disabled: !isReady || busy,
            onChange: () => toggleRow(row.id),
            'aria-label': t('selectRow', { title: displayTitle }),
          }),
          h(
            'div',
            { className: 'as-session' },
            h(
              'div',
              { className: 'as-session__titleline' },
              h('span', { className: 'as-session__title', title: displayTitle }, displayTitle),
              reasonText === null ? null : h('span', { className: 'as-badge' }, reasonText),
            ),
            h(
              'div',
              { className: 'as-session__meta' },
              h('span', { className: 'as-inline-workspace' }, workspaceTitle),
              h('span', { className: 'as-inline-time' }, formatTime(row.modifiedAt)),
            ),
          ),
          h('span', { className: 'as-cell as-cell--workspace', title: workspaceTitle }, workspaceTitle),
          h('span', { className: 'as-cell as-cell--time' }, formatTime(row.modifiedAt)),
          h(
            'span',
            {
              className: 'as-cell as-cell--size',
              title: t('sizeBreakdown', {
                log: formatBytes(row.logBytes),
                cache: formatBytes(row.projectionCacheBytes),
                rewind: formatBytes(row.rewindSnapshotBytes),
              }),
            },
            formatBytes(row.totalBytes),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'as-iconbutton',
              disabled: !isReady || busy,
              title: isReady ? t('deleteRow') : reasonText,
              'aria-label': t('deleteRowLabel', { title: displayTitle }),
              onClick: () => openConfirm([row.id]),
            },
            h(TrashIcon),
          ),
        )
      })

      let listBody
      if (state.rows === null && state.loading) {
        listBody = h(
          'div',
          { className: 'as-state', 'aria-busy': 'true' },
          h('span', { className: 'as-state__title' }, t('loading')),
        )
      } else if (state.rows === null && state.error !== null) {
        listBody = h(
          'div',
          { className: 'as-state', role: 'alert' },
          h('span', { className: 'as-state__title' }, t('loadFailed', { message: errorText(t, state.error) })),
          h(
            'button',
            { type: 'button', className: 'as-button', onClick: () => setRevision((previous) => previous + 1) },
            t('retry'),
          ),
        )
      } else if (rows.length === 0) {
        listBody = h(
          'div',
          { className: 'as-state' },
          h('span', { className: 'as-state__title' }, t('emptyTitle')),
          h('span', { className: 'as-state__desc' }, t('emptyDescription')),
        )
      } else if (visibleRows.length === 0) {
        listBody = h(
          'div',
          { className: 'as-state' },
          h('span', { className: 'as-state__title' }, t('noMatchesTitle')),
          h('span', { className: 'as-state__desc' }, t('noMatchesDescription')),
          h(
            'button',
            { type: 'button', className: 'as-button', onClick: () => updateQuery('') },
            t('clearSearch'),
          ),
        )
      } else {
        listBody = [
          h(
            'div',
            { key: 'head', className: 'as-thead' },
            headCheckbox,
            h('span', null, t('colSession')),
            h('span', { className: 'as-col--workspace' }, t('colWorkspace')),
            h('span', { className: 'as-col--time' }, t('colLastWrite')),
            h('span', { className: 'as-col--size' }, t('colSize')),
            h('span', { 'aria-hidden': 'true' }),
          ),
            h('ul', { key: 'rows', className: 'as-list', 'aria-label': t('listLabel') }, rowNodes),
        ]
      }

      const loadingBar = state.loading
        ? h('div', { className: 'as-progress', role: 'progressbar', 'aria-label': t('loading') }, h('span'))
        : null

      const loadErrorNotice = state.error !== null && state.rows !== null
        ? h(
            'div',
            { className: 'as-notice as-notice--error', role: 'alert' },
            h('span', { className: 'as-notice__text' }, t('loadFailed', { message: errorText(t, state.error) })),
            h(
              'button',
              { type: 'button', className: 'as-button as-button--small', onClick: () => setRevision((previous) => previous + 1) },
              t('retry'),
            ),
          )
        : null
      const loadedHint = loadedCount > 0
        ? h('p', { className: 'as-hint' }, t('loadedHint', { count: loadedCount }))
        : null
      let summaryAttachmentNote = null
      if (state.rows !== null) {
        if (allSelectPreview === null || allSelectPreview.loading) {
          summaryAttachmentNote = t('summaryCalculatingAttachments')
        } else if (allSelectPreview.failed) {
          summaryAttachmentNote = t('summaryAttachmentCalcFailed', { base: formatBytes(reclaimableBytes) })
        } else if (allSelectPreview.attachmentCount > 0) {
          summaryAttachmentNote = t('summaryAttachmentBreakdown', {
            base: formatBytes(reclaimableBytes),
            attachments: formatBytes(allSelectPreview.attachmentBytes),
            count: allSelectPreview.attachmentCount,
          })
        } else {
          summaryAttachmentNote = t('summaryNoAttachments', { base: formatBytes(reclaimableBytes) })
        }
      }
      const summaryAttachmentNode = summaryAttachmentNote === null
        ? null
        : h('p', { className: 'as-hint', role: 'status' }, summaryAttachmentNote)

      const noticeNode = notice === null
        ? null
        : h(
            'div',
            { className: `as-notice as-notice--${notice.tone}`, role: notice.tone === 'error' ? 'alert' : 'status' },
            h('span', { className: 'as-notice__text' }, notice.text),
            h(
              'button',
              {
                type: 'button',
                className: 'as-notice__close',
                'aria-label': t('dismiss'),
                onClick: () => setNotice(null),
              },
              h(CloseIcon),
            ),
          )

      const toolbar = h(
        'div',
        { className: 'as-toolbar' },
        h(
          'label',
          { className: 'as-search' },
          h(SearchIcon),
          h('input', {
            type: 'search',
            className: 'as-input',
            value: query,
            placeholder: t('searchPlaceholder'),
            'aria-label': t('searchLabel'),
            onChange: (event) => updateQuery(event.target.value),
          }),
          query.length > 0
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'as-search__clear',
                  'aria-label': t('clearSearch'),
                  onClick: () => updateQuery(''),
                },
                h(CloseIcon),
              )
            : null,
        ),
        h(
          'span',
          { className: 'as-toolbar__spacer' },
          selectedReadyRows.length > 0 ? t('selectedCount', { count: selectedReadyRows.length }) : '',
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'as-button',
            disabled: state.loading || busy,
            onClick: () => setRevision((previous) => previous + 1),
          },
          t('refresh'),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'as-button as-button--danger',
            disabled: selectedReadyRows.length === 0 || busy || state.loading,
            onClick: () => openConfirm(selectedReadyRows.map((row) => row.id)),
          },
          selectedReadyRows.length === 0
            ? t('deleteSelected')
            : t('deleteSelectedCount', { count: selectedReadyRows.length }),
        ),
      )

      let attachmentMessage = null
      if (dialog !== null && attachmentPreview !== null) {
        if (attachmentPreview.loading) {
          attachmentMessage = t('attachmentPreviewLoading')
        } else if (attachmentPreview.failed) {
          attachmentMessage = t('attachmentPreviewFailed')
        } else if (attachmentPreview.attachmentCount > 0) {
          attachmentMessage = t('attachmentPreviewSome', {
            count: attachmentPreview.attachmentCount,
            size: formatBytes(attachmentPreview.attachmentBytes),
          })
        } else {
          attachmentMessage = t('attachmentPreviewNone')
        }
      }

      const dialogNode = dialog === null
        ? null
        : h(ConfirmDialog, {
            rows: dialog,
            t,
            busy,
            onCancel: () => {
              if (!busy) {
                attachmentPreviewSequence.current += 1
                setDialog(null)
                setAttachmentPreview(null)
              }
            },
            onConfirm: runDelete,
            Portal,
            attachmentMessage,
          })

      return h(
        'div',
        { className: 'as-page', 'data-modal': dialog === null ? 'false' : 'true' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'as-shell' },
          loadingBar,
          h(
            'header',
            { className: 'as-head' },
            h('h1', { ref: headingRef, tabIndex: -1, className: 'as-title' }, t('pageTitle')),
            h('p', { className: 'as-subtitle' }, t('pageDescription')),
          ),
          h(
            'div',
            { className: 'as-stats', role: 'group', 'aria-label': t('summaryLabel') },
            h(
              'div',
              { className: 'as-stat' },
              h('span', { className: 'as-stat__value' }, statValue),
              h('span', { className: 'as-stat__label' }, t('summaryArchived')),
            ),
            h(
              'div',
              { className: 'as-stat' },
              h('span', { className: 'as-stat__value' }, state.rows === null ? '—' : formatBytes(reclaimableIncludingAttachments)),
              h('span', { className: 'as-stat__label' }, t('summaryReclaimable')),
            ),
          ),
          summaryAttachmentNode,
          loadedHint,
          noticeNode,
          loadErrorNotice,
          toolbar,
          h(
            'section',
            { className: 'as-card', 'aria-busy': state.loading ? 'true' : undefined },
            listBody,
          ),
          h('footer', { className: 'as-foot' }, h('span', null, t('footnote'))),
        ),
        dialogNode,
      )
    }

    const CSS = `
.as-page, .as-page * { box-sizing: border-box; }
.as-page {
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  container-type: inline-size;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.as-page[data-modal="true"] { overflow-y: hidden; }
.as-shell {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 1040px;
  min-height: 100%;
  margin: 0 auto;
  padding: 36px clamp(20px, 4vw, 48px) 48px;
}
.as-head { display: flex; flex-direction: column; gap: 6px; }
.as-title { margin: 0; font-size: 22px; line-height: 30px; font-weight: 600; letter-spacing: -0.01em; }
.as-title:focus-visible { border-radius: 4px; outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 3px; }
.as-subtitle { margin: 0; max-width: 680px; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.as-hint { margin: -8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.as-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 28px;
  padding: 14px 18px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.as-stat { display: flex; align-items: baseline; gap: 8px; min-width: 104px; }
.as-stat__value { font-size: 20px; line-height: 26px; font-weight: 600; font-variant-numeric: tabular-nums; }
.as-stat__label { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.as-progress { position: absolute; top: 0; left: 0; right: 0; height: 2px; overflow: hidden; border-radius: 2px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); }
.as-progress span { display: block; width: 35%; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); animation: as-progress 1.1s ease-in-out infinite; }
@keyframes as-progress { from { transform: translateX(-120%); } to { transform: translateX(330%); } }
@media (prefers-reduced-motion: reduce) { .as-progress span { animation: none; width: 100%; } }
.as-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.as-toolbar__spacer { flex: 1 1 auto; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; text-align: right; }
.as-search { position: relative; display: block; flex: 1 1 240px; max-width: 360px; min-width: 170px; }
.as-search__icon { position: absolute; top: 50%; left: 10px; margin-top: -8px; color: var(--dsw-alias-label-secondary); pointer-events: none; }
.as-input { width: 100%; height: 34px; padding: 0 32px 0 32px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; outline: none; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; }
.as-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: 0.85; }
.as-input:focus-visible { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }
.as-search__clear { position: absolute; top: 50%; right: 4px; display: inline-flex; width: 26px; height: 26px; align-items: center; justify-content: center; margin-top: -13px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.as-search__clear:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.as-button { display: inline-flex; height: 34px; align-items: center; justify-content: center; gap: 6px; padding: 0 12px; white-space: nowrap; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; cursor: pointer; }
.as-button:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.as-button:focus-visible, .as-iconbutton:focus-visible, .as-notice__close:focus-visible, .as-search__clear:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.as-button:disabled, .as-iconbutton:disabled { opacity: 0.45; cursor: default; }
.as-button--small { height: 28px; padding: 0 10px; }
.as-button--danger { border-color: transparent; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 86%, var(--dsw-alias-label-primary)); color: var(--dsw-alias-bg-base); }
.as-button--danger:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 84%, var(--dsw-alias-label-primary)); }
.as-card { display: flex; flex-direction: column; overflow: hidden; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.as-thead, .as-row { display: grid; grid-template-columns: 25px minmax(0, 1fr) 142px 122px 78px 28px; column-gap: 12px; align-items: center; padding: 0 16px; }
.as-thead { min-height: 36px; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; letter-spacing: 0.02em; }
.as-list { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
.as-row { min-height: 62px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.as-row:last-child { border-bottom: 0; }
.as-row:hover { background: var(--dsw-alias-bg-layer-2); }
.as-checkbox { width: 15px; height: 15px; margin: 0; accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
.as-checkbox:disabled { cursor: default; }
.as-session { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.as-session__titleline { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0; }
.as-session__title { overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.as-session__meta { display: none; align-items: center; gap: 8px; min-width: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.as-cell { overflow: hidden; color: var(--dsw-alias-label-secondary); text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.as-cell--size { font-variant-numeric: tabular-nums; text-align: right; }
.as-badge { display: inline-flex; align-items: center; flex: none; padding: 0 6px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 42%, transparent); border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 18px; }
.as-iconbutton { display: inline-flex; width: 28px; height: 28px; align-items: center; justify-content: center; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.as-iconbutton:hover:not(:disabled) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 12%, transparent); color: var(--dsw-alias-state-error-primary); }
.as-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: 190px; padding: 28px; color: var(--dsw-alias-label-secondary); text-align: center; }
.as-state__title { color: var(--dsw-alias-label-primary); font-size: 14px; font-weight: 500; }
.as-state__desc { font-size: 13px; }
.as-notice { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.as-notice--error { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.as-notice--success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 38%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.as-notice--warning { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 38%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, var(--dsw-alias-bg-layer-1)); }
.as-notice__text { flex: 1 1 auto; min-width: 0; padding-top: 5px; }
.as-notice__close { display: inline-flex; flex: none; width: 26px; height: 26px; align-items: center; justify-content: center; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.as-notice__close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.as-foot { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.as-modal-layer { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 24px; background: rgba(0, 0, 0, 0.46); }
.as-modal { width: min(100%, 520px); max-height: min(80vh, 700px); overflow-y: auto; padding: 24px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 16px; background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); box-shadow: 0 20px 60px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent); }
.as-modal:focus { outline: none; }
.as-modal__title { margin: 0; font-size: 18px; line-height: 26px; font-weight: 600; overflow-wrap: anywhere; }
.as-modal__desc { margin: 10px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.as-modal__list { display: flex; flex-direction: column; gap: 8px; max-height: 210px; overflow-y: auto; margin: 14px 0 0; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); list-style: none; }
.as-modal__item { display: flex; flex-direction: column; gap: 1px; min-height: 34px; }
.as-modal__row { display: flex; align-items: baseline; justify-content: space-between; gap: 14px; min-width: 0; }
.as-modal__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.as-modal__size { flex: none; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; }
.as-modal__meta { overflow: hidden; color: var(--dsw-alias-label-secondary); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.as-modal__attachments { margin: 12px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.as-modal__warning { margin: 14px 0 0; color: var(--dsw-alias-state-error-primary); font-size: 13px; line-height: 20px; }
.as-modal__actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 22px; }
@container (max-width: 780px) {
  .as-thead, .as-row { grid-template-columns: 25px minmax(0, 1fr) 74px 28px; }
  .as-col--workspace, .as-col--time, .as-cell--workspace, .as-cell--time { display: none; }
  .as-session__meta { display: flex; }
  .as-toolbar__spacer { display: none; }
}
@media (max-width: 520px) {
  .as-shell { gap: 14px; padding-top: 24px; }
  .as-stats { gap: 20px; padding: 12px 14px; }
  .as-toolbar { align-items: stretch; }
  .as-search { flex-basis: 100%; max-width: none; }
  .as-toolbar > .as-button { flex: 1 1 auto; }
  .as-thead, .as-row { padding: 0 12px; column-gap: 8px; }
  .as-modal-layer { padding: 14px; }
  .as-modal { padding: 20px; }
}
`

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, TEXT), 'archived-sessions: locale')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 30,
              label: () => t('navLabel'),
            },
            SidebarIcon,
          ),
        )

        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
            },
            Page,
          ),
        )
      },
    }
  },
})
