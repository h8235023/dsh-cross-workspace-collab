/**
 * Cross-workspace collaboration — browser half.
 *
 * One button in the conversation title bar opens a panel that configures this
 * conversation and every other conversation independently. Each conversation
 * has its own level (Closed / Read / Ask) and starts Closed, so nothing is
 * reachable from outside until the user grants it.
 *
 * Everything is styled with inline style objects: React applies them through
 * the CSSOM, so the panel looks the same whether or not a stylesheet channel
 * exists, and it never depends on a <style> tag taking effect.
 */

window.__ModuleLoader__.load({
  id: 'dsh-cross-workspace-collab',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const createPortal = (() => {
      try {
        const dom = require('react-dom')
        return typeof dom?.createPortal === 'function' ? dom.createPortal.bind(dom) : undefined
      } catch {
        return undefined
      }
    })()

    const NS = 'crossWorkspaceCollab'
    const API_PATH = '/cross-workspace-collab/api'
    const CLASS = 'cwc'

    const EN = {
      button: 'Cross-workspace access',
      title: 'Cross-workspace collaboration',
      intro: 'Each conversation is configured on its own, and every conversation starts closed. Access uses the '
        + 'lower of the two sides\' levels.',
      selfSection: 'This conversation',
      selfHint: 'What other conversations may do with this one.',
      othersSection: 'Other conversations',
      othersHint: 'What this conversation may do with each of them.',
      defaultNote: 'Default: no external access. A conversation stays unreachable until you set its level here.',
      search: 'Filter by title, path, or id',
      refresh: 'Refresh',
      close: 'Close',
      loading: 'Loading conversations…',
      empty: 'No other conversation is available yet.',
      emptyFiltered: 'No conversation matches this filter.',
      untitled: 'Untitled conversation',
      off: 'Closed',
      read: 'Read',
      ask: 'Ask',
      levelGroup: 'Access level',
      running: 'Running',
      subagent: 'Subagent',
      missing: 'Unavailable',
      self: 'This conversation',
      saved: 'Saved',
      enabled: 'enabled',
      total: 'total',
      failed: 'Could not load the permission list. Is the plugin\'s Host half running?',
      saveFailed: 'Could not save: ',
      least: 'Least privilege',
      localOnly: 'Local machine only',
      effectiveRead: 'This conversation may read it',
      effectiveAsk: 'This conversation may read it and ask it questions',
      effectiveNone: 'No access in this direction',
      closePanel: 'Close panel',
    }

    const ZH = {
      button: '跨工作区访问',
      title: '跨工作区协作',
      intro: '每个对话各自独立设置，默认全部关闭；实际可用权限取两个对话中较低的一方。',
      selfSection: '本会话',
      selfHint: '决定其他对话能以什么权限访问本会话。',
      othersSection: '其他对话',
      othersHint: '决定本会话能对这些对话做什么。',
      defaultNote: '默认无任何外部权限：不在这里设置，任何对话都无法访问它。',
      search: '按标题、路径或 ID 筛选',
      refresh: '刷新',
      close: '关闭',
      loading: '正在加载对话…',
      empty: '还没有其他可管理的对话。',
      emptyFiltered: '没有匹配该筛选条件的对话。',
      untitled: '未命名对话',
      off: '关闭',
      read: '只读',
      ask: '可提问',
      levelGroup: '访问级别',
      running: '运行中',
      subagent: '子智能体',
      missing: '不可用',
      self: '本会话',
      saved: '已保存',
      enabled: '已启用',
      total: '总数',
      failed: '无法读取权限列表。插件的 Host 半区没有运行吗？',
      saveFailed: '保存失败：',
      least: '最低权限',
      localOnly: '仅本机可用',
      effectiveRead: '本会话可以读它',
      effectiveAsk: '本会话可以读它并提问',
      effectiveNone: '这个方向没有权限',
      closePanel: '关闭面板',
    }

    const LEVEL_LABEL = { off: 'off', read: 'read', ask: 'ask' }
    const LEVEL_RANK = { off: 0, read: 1, ask: 2 }

    const C = {
      text: 'var(--dsw-alias-label-primary)',
      dim: 'var(--dsw-alias-label-secondary)',
      border: 'var(--dsw-alias-border-l1)',
      borderStrong: 'var(--dsw-alias-border-l2)',
      layer1: 'var(--dsw-alias-bg-layer-1)',
      layer2: 'var(--dsw-alias-bg-layer-2)',
      overlay: 'var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-1))',
      brand: 'var(--dsw-alias-brand-primary)',
      idle: 'var(--dsw-alias-state-idle-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
    }

    const S = {
      backdrop: {
        position: 'fixed', inset: 0, zIndex: 2147483000,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20, background: 'rgba(0, 0, 0, 0.38)',
      },
      dialog: {
        display: 'flex', flexDirection: 'column', width: 'min(640px, 100%)',
        maxHeight: 'min(80vh, 760px)', borderRadius: 14, border: `1px solid ${C.border}`,
        background: C.overlay, color: C.text, overflow: 'hidden',
        boxShadow: '0 18px 48px rgba(0, 0, 0, 0.30)', outline: 'none',
        fontSize: 13, lineHeight: 1.5,
      },
      head: { display: 'flex', alignItems: 'flex-start', gap: 12, padding: '16px 18px 10px' },
      headText: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 },
      title: { margin: 0, fontSize: 15, fontWeight: 600, color: C.text },
      intro: { margin: 0, fontSize: 12.5, lineHeight: 1.6, color: C.dim },
      close: {
        flex: '0 0 auto', width: 28, height: 28, border: 0, borderRadius: 8,
        background: 'transparent', color: C.dim, fontSize: 15, lineHeight: 1, cursor: 'pointer',
      },
      note: {
        margin: '0 18px 10px', padding: '9px 11px', borderRadius: 9,
        background: C.layer2, border: `1px solid ${C.border}`,
        fontSize: 12, lineHeight: 1.6, color: C.dim,
      },
      bar: { display: 'flex', alignItems: 'center', gap: 8, padding: '0 18px 10px' },
      search: {
        flex: '1 1 auto', minWidth: 0, padding: '6px 10px', borderRadius: 8,
        border: `1px solid ${C.border}`, background: C.layer1, color: C.text,
        fontSize: 12.5, outline: 'none',
      },
      count: { fontSize: 12, color: C.dim, whiteSpace: 'nowrap' },
      button: {
        padding: '6px 11px', borderRadius: 8, border: `1px solid ${C.border}`,
        background: C.layer1, color: C.text, fontSize: 12.5, cursor: 'pointer',
      },
      list: {
        flex: '1 1 auto', minHeight: 120, overflowY: 'auto', overflowX: 'hidden',
        padding: '0 18px 8px', display: 'flex', flexDirection: 'column', gap: 12,
      },
      section: { display: 'flex', flexDirection: 'column', gap: 6 },
      sectionHead: { display: 'flex', alignItems: 'baseline', gap: 8, padding: '0 2px' },
      sectionTitle: { fontSize: 12, fontWeight: 600, color: C.text },
      sectionHint: { fontSize: 11.5, color: C.dim },
      card: {
        display: 'flex', alignItems: 'center', gap: 10, padding: '9px 11px',
        borderRadius: 10, border: `1px solid ${C.border}`, background: C.layer1,
      },
      cardMain: { flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 },
      name: {
        fontSize: 13, fontWeight: 500, color: C.text,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      },
      meta: {
        fontSize: 11.5, color: C.dim,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      },
      tag: {
        display: 'inline-block', marginLeft: 6, padding: '0 6px', borderRadius: 999,
        border: `1px solid ${C.border}`, fontSize: 10.5, color: C.dim, verticalAlign: 1,
      },
      tagSelf: { borderColor: C.brand, color: C.brand },
      levels: {
        display: 'inline-flex', flex: '0 0 auto', border: `1px solid ${C.border}`,
        borderRadius: 8, overflow: 'hidden', background: C.layer2,
      },
      level: {
        padding: '4px 9px', fontSize: 12, border: 0, background: 'transparent',
        color: C.dim, cursor: 'pointer',
      },
      state: { fontSize: 12.5, color: C.dim, padding: '14px 2px' },
      errorBox: {
        margin: '0 18px 10px', fontSize: 12.5, color: C.error, padding: '8px 10px',
        borderRadius: 9, border: `1px solid ${C.error}`,
      },
      foot: {
        display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
        padding: '10px 18px 13px', borderTop: `1px solid ${C.border}`,
        fontSize: 11.5, color: C.dim,
      },
      toast: { fontSize: 11.5, color: C.success },
      trigger: {
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 28, height: 28, padding: 0, border: 0, borderRadius: 8,
        background: 'transparent', color: C.dim, cursor: 'pointer',
      },
      triggerOn: { background: C.layer2, color: C.brand },
    }

    /** POST one method and unwrap the value, or throw the reported message. */
    async function callApi(method, payload) {
      const response = await fetch(API_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.assign({ method }, payload === undefined ? {} : payload)),
      })
      const parsed = await response.json().catch(() => null)
      if (!response.ok || parsed === null || parsed.ok !== true) {
        const message = parsed !== null && parsed.error !== undefined && typeof parsed.error.message === 'string'
          ? parsed.error.message
          : `HTTP ${response.status}`
        throw new Error(message)
      }
      return parsed.value
    }

    /** `MM-DD HH:mm` without depending on the browser locale. */
    function formatTime(value) {
      if (!Number.isFinite(value) || value <= 0) return ''
      const date = new Date(value)
      const pad = n => String(n).padStart(2, '0')
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /** Short path label that keeps the useful tail. */
    function shortPath(value) {
      if (typeof value !== 'string' || value === '') return ''
      return value.length <= 40 ? value : `…${value.slice(-39)}`
    }

    /** The conversation glyph, shared by the trigger and the panel title. */
    function Glyph(props) {
      const size = props?.size ?? 17
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: false, style: { display: 'block' },
      },
        h('path', { d: 'M3.5 6.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H8l-3 2.2V12.5H5.5a2 2 0 0 1-2-2z' }),
        h('path', { d: 'M14.5 10.5h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H18v2.2l-3-2.2h-2.5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z' }),
      )
    }

    /** One level control for a single conversation. */
    function LevelControl(props) {
      const { translate, level, disabled, onChange, label } = props
      return h('div', { style: S.levels, role: 'group', 'aria-label': `${translate('levelGroup')}: ${label}` },
        ['off', 'read', 'ask'].map(value => {
          const active = level === value
          return h('button', {
            key: value,
            type: 'button',
            style: active
              ? { ...S.level, background: value === 'off' ? C.idle : C.brand, color: '#ffffff' }
              : S.level,
            'aria-pressed': active,
            disabled,
            onClick: () => onChange(value),
          }, translate(LEVEL_LABEL[value]))
        }),
      )
    }

    /** One conversation row. */
    function Row(props) {
      const { translate, row, isSelf, pending, onLevel, extra } = props
      const level = typeof row.level === 'string' ? row.level : 'off'
      const title = typeof row.title === 'string' && row.title !== '' ? row.title : translate('untitled')
      const meta = [
        shortPath(row.cwd),
        formatTime(row.updatedAt),
        typeof row.sessionId === 'string' ? row.sessionId.slice(0, 8) : '',
      ].filter(part => part !== '').join(' · ')
      return h('div', {
        style: {
          ...S.card,
          ...(level === 'ask' ? { borderColor: C.brand } : level === 'read' ? { borderColor: C.borderStrong } : null),
          ...(isSelf ? { background: C.layer2 } : null),
        },
      },
        h('div', { style: S.cardMain },
          h('div', { style: S.name, title },
            title,
            isSelf ? h('span', { style: { ...S.tag, ...S.tagSelf } }, translate('self')) : null,
            row.running === true
              ? h('span', { style: S.tag }, h('span', {
                style: { display: 'inline-block', width: 5, height: 5, borderRadius: '50%', marginRight: 4, background: C.success },
              }), translate('running'))
              : null,
            row.origin === 'subagent' ? h('span', { style: S.tag }, translate('subagent')) : null,
            row.missing === true ? h('span', { style: S.tag }, translate('missing')) : null,
          ),
          h('div', { style: S.meta, title: row.cwd }, meta),
          extra === undefined ? null : h('div', { style: { fontSize: 11.5, color: C.dim, marginTop: 2 } }, extra),
        ),
        h(LevelControl, {
          translate,
          label: title,
          level,
          disabled: pending,
          onChange: value => onLevel(row.sessionId, value),
        }),
      )
    }

    /**
     * The grant editor.
     * @param props - translator, current session id, close handler, locale subscriber.
     * @returns the modal dialog.
     */
    function Panel(props) {
      const { translate, selfSessionId, onClose, subscribeLocale } = props
      const [state, setState] = React.useState({ status: 'loading', sessions: [], enabledCount: 0 })
      const [query, setQuery] = React.useState('')
      const [pendingId, setPendingId] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [toast, setToast] = React.useState(null)
      const [, setLocaleTick] = React.useState(0)
      const dialogRef = React.useRef(null)

      React.useEffect(() => {
        if (typeof subscribeLocale !== 'function') return undefined
        return subscribeLocale(() => setLocaleTick(value => value + 1))
      }, [subscribeLocale])

      const reload = React.useCallback(async () => {
        try {
          const value = await callApi('state')
          setState({ status: 'ready', ...value })
          setError(null)
        } catch {
          setState({ status: 'error', sessions: [], enabledCount: 0 })
          setError(translate('failed'))
        }
      }, [translate])

      React.useEffect(() => { void reload() }, [reload])

      React.useEffect(() => {
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          onClose()
        }
        document.addEventListener('keydown', onKey, true)
        return () => document.removeEventListener('keydown', onKey, true)
      }, [onClose])

      React.useEffect(() => { dialogRef.current?.focus?.() }, [])

      React.useEffect(() => {
        if (toast === null) return undefined
        const timer = setTimeout(() => setToast(null), 1600)
        return () => clearTimeout(timer)
      }, [toast])

      const setLevel = async (sessionId, level) => {
        setPendingId(sessionId)
        setError(null)
        try {
          const value = await callApi('set-level', { sessionId, level })
          setState({ status: 'ready', ...value })
          setToast(translate('saved'))
        } catch (cause) {
          setError(`${translate('saveFailed')}${cause instanceof Error ? cause.message : String(cause)}`)
        } finally {
          setPendingId(null)
        }
      }

      const rows = Array.isArray(state.sessions) ? state.sessions : []
      const selfRow = typeof selfSessionId === 'string'
        ? rows.find(row => row.sessionId === selfSessionId)
        : undefined
      const needle = query.trim().toLowerCase()
      const matches = row => needle === '' || [row.title, row.cwd, row.sessionId]
        .filter(value => typeof value === 'string')
        .join(' ')
        .toLowerCase()
        .includes(needle)
      const others = rows.filter(row => row.sessionId !== selfSessionId).filter(matches)

      const groups = []
      const byPath = new Map()
      for (const row of others) {
        const key = typeof row.cwd === 'string' && row.cwd !== '' ? row.cwd : ''
        let group = byPath.get(key)
        if (group === undefined) {
          group = { cwd: key, rows: [] }
          byPath.set(key, group)
          groups.push(group)
        }
        group.rows.push(row)
      }

      /** The effective permission for one other conversation. */
      const effectiveHint = (row) => {
        const selfLevel = selfRow?.level ?? 'off'
        const otherLevel = row.level ?? 'off'
        const effective = LEVEL_RANK[selfLevel] <= LEVEL_RANK[otherLevel] ? selfLevel : otherLevel
        if (effective === 'ask') return translate('effectiveAsk')
        if (effective === 'read') return translate('effectiveRead')
        return translate('effectiveNone')
      }

      const body = state.status === 'loading'
        ? h('div', { style: S.state }, translate('loading'))
        : h(React.Fragment, null,
          selfRow === undefined ? null : h('div', { style: S.section },
            h('div', { style: S.sectionHead },
              h('span', { style: S.sectionTitle }, translate('selfSection')),
              h('span', { style: S.sectionHint }, translate('selfHint')),
            ),
            h(Row, {
              translate,
              row: selfRow,
              isSelf: true,
              pending: pendingId === selfRow.sessionId,
              onLevel: setLevel,
            }),
          ),
          h('div', { style: S.section },
            h('div', { style: S.sectionHead },
              h('span', { style: S.sectionTitle }, translate('othersSection')),
              h('span', { style: S.sectionHint }, translate('othersHint')),
            ),
            rows.length <= 1
              ? h('div', { style: S.state }, translate('empty'))
              : others.length === 0
                ? h('div', { style: S.state }, translate('emptyFiltered'))
                : groups.map(group => h('div', { key: group.cwd === '' ? '∅' : group.cwd, style: { display: 'flex', flexDirection: 'column', gap: 5 } },
                  h('div', { style: { ...S.sectionHint, padding: '2px 2px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: group.cwd },
                    group.cwd === '' ? '—' : group.cwd),
                  group.rows.map(row => h(Row, {
                    key: row.sessionId,
                    translate,
                    row,
                    isSelf: false,
                    pending: pendingId === row.sessionId,
                    onLevel: setLevel,
                    extra: effectiveHint(row),
                  })),
                )),
          ),
        )

      const content = h('div', {
        style: S.backdrop,
        onMouseDown: event => { if (event.target === event.currentTarget) onClose() },
      }, h('div', {
        ref: dialogRef,
        style: S.dialog,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': translate('title'),
        tabIndex: -1,
      },
        h('div', { style: S.head },
          h('div', { style: S.headText },
            h('h2', { style: S.title }, translate('title')),
            h('p', { style: S.intro }, translate('intro')),
          ),
          h('button', {
            type: 'button',
            style: S.close,
            'aria-label': translate('closePanel'),
            title: translate('close'),
            onClick: onClose,
          }, '✕'),
        ),
        h('div', { style: S.note }, h('strong', null, translate('least')), ' — ', translate('defaultNote')),
        h('div', { style: S.bar },
          h('input', {
            type: 'search',
            style: S.search,
            value: query,
            placeholder: translate('search'),
            'aria-label': translate('search'),
            onChange: event => setQuery(event.target.value),
          }),
          h('span', { style: S.count },
            `${state.enabledCount ?? 0} ${translate('enabled')} / ${rows.length} ${translate('total')}`),
          h('button', { type: 'button', style: S.button, onClick: () => { void reload() } },
            translate('refresh')),
          toast === null ? null : h('span', { style: S.toast }, toast),
        ),
        error === null ? null : h('div', { style: S.errorBox, role: 'alert' }, error),
        h('div', { style: S.list }, body),
        h('div', { style: S.foot },
          h('span', null, translate('localOnly')),
          h('span', { style: { fontFamily: 'ui-monospace, monospace' } },
            'collab_list_peers · collab_read_conversation · collab_ask_agent'),
        ),
      ))

      return createPortal === undefined ? content : createPortal(content, document.body)
    }

    /**
     * The title-bar trigger: one small button that opens the grant panel.
     * @param props - translator, the slot's sessionId, and the locale subscriber.
     * @returns the trigger button and its panel when open.
     */
    function HeaderAction(props) {
      const { translate, sessionId, subscribeLocale } = props
      const [open, setOpen] = React.useState(false)
      const [hover, setHover] = React.useState(false)
      const close = React.useCallback(() => setOpen(false), [])
      const triggerStyle = open || hover ? { ...S.trigger, ...S.triggerOn } : S.trigger
      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          style: triggerStyle,
          className: `${CLASS}-trigger`,
          'data-on': open ? 'true' : 'false',
          'aria-label': translate('button'),
          'aria-expanded': open,
          title: translate('button'),
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          onClick: () => setOpen(value => !value),
        }, h(Glyph)),
        open ? h(Panel, { translate, selfSessionId: sessionId, onClose: close, subscribeLocale }) : null,
      )
    }

    /**
     * Bind the trigger to the bundle's translator. The slot supplies
     * `sessionId` as a standard prop, so only the translator is added here.
     * @param translator - the bundle's key translator for the active language.
     * @param listener - locale subscription used to re-render the panel.
     * @returns the slot component.
     */
    function bindAction(translator, listener) {
      return function BoundHeaderAction(props) {
        return h(HeaderAction, {
          ...props,
          translate: translator,
          subscribeLocale: listener,
          sessionId: props.sessionId,
        })
      }
    }

    return {
      name: 'dsh-cross-workspace-collab',
      inject: ['slots', 'locale'],
      apply(ctx) {
        try {
          ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'cross-workspace-collab: dictionaries')
        } catch {
          /* the bundle's own dictionary still drives every label */
        }
        let bound
        try { bound = ctx.locale.bind(NS) } catch { bound = undefined }

        /** The active application language, best effort across locales. */
        const useChinese = () => {
          let active = ''
          try {
            const snapshot = ctx.locale.getLocale()
            active = typeof snapshot?.active === 'string' ? snapshot.active : ''
          } catch {
            active = ''
          }
          if (active === '') {
            const language = typeof document !== 'undefined' && typeof document.documentElement?.lang === 'string'
              ? document.documentElement.lang
              : (typeof navigator !== 'undefined' && typeof navigator.language === 'string' ? navigator.language : '')
            active = language
          }
          return active.toLowerCase().startsWith('zh')
        }

        /**
         * Translate one key. The bundle's own dictionary wins so the copy is
         * always the active language even when the locale catalog is absent.
         */
        const translate = (key) => {
          const dict = useChinese() ? ZH : EN
          const local = dict[key] ?? EN[key]
          if (typeof local === 'string') return local
          if (typeof bound === 'function') {
            try {
              const value = bound(key)
              if (typeof value === 'string' && value !== '' && value !== key) return value
            } catch {
              /* fall through to the key */
            }
          }
          return key
        }

        const subscribeLocale = (() => {
          try {
            return typeof ctx.locale.subscribe === 'function' ? ctx.locale.subscribe.bind(ctx.locale) : undefined
          } catch {
            return undefined
          }
        })()

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'cross-workspace-collab',
          order: 40,
          label: () => translate('button'),
        }, bindAction(translate, subscribeLocale)))
      },
    }
  },
})
