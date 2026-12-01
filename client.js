/**
 * Relay 的浏览器半：设置面板里的「应用权限」页。
 *
 * 只做展示和操作，手里没有凭证不参与授权判断——放松权限的操作会由 Host
 * 弹一次系统确认框，所以这里的请求被伪造也提不了权。
 *
 * 样式全部挂在 `.relay-*` 类名上，用宿主的设计变量（`--dsw-*`）取色，
 * 这样浅色/深色主题都跟着走，不用自己判断。
 */

window.__ModuleLoader__.load({
  id: '@kir_sleeping/dsh-relay',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const BASE = '/x/relay'
    const LEVELS = [
      { value: 0, label: '禁止' },
      { value: 1, label: '每条确认' },
      { value: 2, label: '信任已确认标记' },
      { value: 3, label: '完全信任' },
    ]

    const STYLE_TEXT = `
.relay-root { font-size: 13px; color: var(--dsw-alias-label-primary); }
.relay-head { display: flex; align-items: flex-start; gap: 12px; padding: 2px 0 10px; }
.relay-head-text { flex: 1; min-width: 0; }
.relay-title { font-size: 14px; line-height: 22px; }
.relay-desc { margin-top: 2px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.relay-help { flex: none; width: 24px; height: 24px; padding: 0; border-radius: 999px; border: .5px solid var(--dsw-alias-border-l2); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; font-size: 12px; line-height: 22px; }
@media (hover: hover) { .relay-help:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.relay-panel { margin: 0 0 12px; padding: 12px 14px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; line-height: 1.75; color: var(--dsw-alias-label-secondary); }
.relay-panel b { color: var(--dsw-alias-label-primary); font-weight: 500; }
.relay-panel p { margin: 0 0 8px; }
.relay-panel p:last-child { margin-bottom: 0; }
.relay-panel ul { margin: 0 0 10px; padding-left: 18px; }
.relay-panel ul:last-child { margin-bottom: 0; }
.relay-panel li { margin: 0 0 4px; }
.relay-error, .relay-empty { margin: 0 0 12px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.relay-error { color: var(--dsw-alias-state-error-primary); }
.relay-table-wrap { max-height: 264px; overflow-y: auto; overscroll-behavior: contain; border-radius: var(--dsw-radius-md); }
.relay-table { width: 100%; border-collapse: collapse; }
.relay-table th { position: sticky; top: 0; z-index: 1; background: var(--dsw-alias-bg-layer-2); text-align: left; font-weight: 500; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); padding: 6px 10px; border-bottom: .5px solid var(--dsw-alias-border-l2); }
.relay-table td { padding: 10px; border-bottom: .5px solid var(--dsw-alias-border-l2); font-size: 13px; }
.relay-table tbody tr:last-child td { border-bottom: none; }
@media (hover: hover) { .relay-table tbody tr:hover td { background: var(--dsw-alias-interactive-bg-hover); } }
.relay-source { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 12px; }
.relay-select { height: 28px; padding: 0 8px; border: none; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; }
.relay-select:disabled { color: var(--dsw-alias-label-tertiary); cursor: default; }
.relay-actions { display: flex; gap: 4px; flex-wrap: wrap; }
.relay-btn { height: 26px; padding: 0 10px; border: none; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
@media (hover: hover) { .relay-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }
.relay-btn:disabled { opacity: .45; cursor: default; }
.relay-row { display: flex; align-items: center; gap: 12px; padding: 16px 0 4px; border-top: .5px solid var(--dsw-alias-border-l2); margin-top: 4px; }
.relay-row-icon { flex: none; width: 36px; height: 36px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); display: flex; align-items: center; justify-content: center; color: var(--dsw-alias-label-secondary); }
.relay-row-text { flex: 1; min-width: 0; }
.relay-row-title { display: flex; align-items: center; gap: 6px; font-size: 14px; line-height: 22px; }
.relay-badge { flex: none; font-size: 10px; line-height: 16px; padding: 0 6px; border-radius: 999px; background: var(--dsw-alias-bg-module-platform); color: var(--dsw-alias-label-tertiary); }
.relay-row-desc { margin-top: 2px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 18px; }
.relay-switch { position: relative; flex: none; width: 40px; height: 24px; }
.relay-switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.relay-switch-track { position: absolute; inset: 0; border-radius: 999px; background: var(--dsw-alias-border-l2); transition: background .15s ease; pointer-events: none; }
.relay-switch-track::after { content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 999px; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.2); transition: transform .15s ease; }
.relay-switch input:checked + .relay-switch-track { background: var(--dsw-alias-brand-primary-new-colorprimary-new-color, #2563eb); }
.relay-switch input:checked + .relay-switch-track::after { transform: translateX(16px); }
.relay-switch input:disabled + .relay-switch-track { opacity: .45; cursor: default; }
.relay-switch input:focus-visible + .relay-switch-track { box-shadow: 0 0 0 2px var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary, #2563eb)); }
`

    async function request(method, path, body) {
      const init = { method }
      if (body !== undefined) {
        init.headers = { 'Content-Type': 'application/json' }
        init.body = JSON.stringify(body)
      }
      const response = await fetch(BASE + path, init)
      let payload = {}
      try {
        payload = await response.json()
      } catch {
        payload = {}
      }
      if (!response.ok) {
        throw new Error(`${payload.code || `HTTP ${response.status}`}：${payload.message || ''}`)
      }
      return payload
    }

    function RelaySettings() {
      const [rows, setRows] = React.useState([])
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [helpOpen, setHelpOpen] = React.useState(false)
      const [agentTools, setAgentTools] = React.useState(null)

      const load = React.useCallback(async () => {
        try {
          const payload = await request('GET', '/sources')
          setRows(Array.isArray(payload.sources) ? payload.sources : [])
        } catch (failure) {
          setError(String(failure.message || failure))
        }
        try {
          const setting = await request('GET', '/agent-tools')
          setAgentTools(setting.enabled === true)
        } catch {
          setAgentTools(null)
        }
      }, [])

      React.useEffect(() => {
        load()
      }, [load])

      const run = React.useCallback(async (path, body) => {
        setBusy(true)
        setError('')
        try {
          await request('POST', path, body)
        } catch (failure) {
          setError(String(failure.message || failure))
        } finally {
          setBusy(false)
          load()
        }
      }, [load])

      const rows_ = rows.map((row) => h('tr', { key: row.source },
        h('td', null, h('span', { className: 'relay-source' }, row.source)),
        h('td', null,
          h('select', {
            className: 'relay-select',
            value: String(row.level),
            disabled: busy || !row.hasToken,
            onChange: (event) => {
              const level = Number(event.currentTarget.value)
              if (level !== row.level) run('/sources/level', { source: row.source, level })
            },
          }, LEVELS.map((option) => h('option', { key: option.value, value: String(option.value) }, option.label)))),
        h('td', null, row.hasToken ? '已持有' : '—'),
        h('td', null,
          h('div', { className: 'relay-actions' },
            row.hasToken
              ? h('button', { className: 'relay-btn', disabled: busy, onClick: () => run('/sources/reset', { source: row.source }) }, '重置凭证')
              : h('button', { className: 'relay-btn', disabled: busy, onClick: () => run('/sources/clear', { source: row.source }) }, '解除禁止'),
            h('button', { className: 'relay-btn', disabled: busy, onClick: () => run('/sources/delete', { source: row.source }) }, '删除')))))

      const help = h('div', { className: 'relay-panel' },
        h('p', null, h('b', null, '四个级别分别是什么意思')),
        h('ul', null,
          h('li', null, h('b', null, '0 禁止'), '　直接拒绝，不弹窗，应用收不到任何回应。'),
          h('li', null, h('b', null, '1 每条确认'), '　应用每发一条消息都弹一次系统确认框。新接入的应用默认是这一级。'),
          h('li', null, h('b', null, '2 信任已确认标记'), '　应用声明是你亲手触发的就放行；它自己在后台发起的仍然弹窗。'),
          h('li', null, h('b', null, '3 完全信任'), '　不再询问，直接执行。')),
        h('p', null, h('b', null, '给权限前请想清楚')),
        h('ul', null,
          h('li', null, '这套权限防的是', h('b', null, '有害请求'), '，不是防你自己。你信任的应用可以给 3 级——那样它全程没有弹窗，用起来才顺。'),
          h('li', null, h('b', null, '3 级就是全权限：'), 'agent 能读写文件、执行命令、联网。只给自己写的或完全信得过的应用。'),
          h('li', null, '放宽权限（提高级别、重置凭证）会弹一次系统确认框；收紧（降低级别、禁止）立即生效，不弹窗。'),
          h('li', null, '应用可以把消息投递到你的任意会话（比如你正在聊的那个）。弹窗里会写明投递到哪个会话；3 级不弹窗。'),
          h('li', null, '拿不准就留在 1 级，先看着它跑几次再决定。')))

      const chatIcon = h('svg', {
        width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
      h('path', { d: 'M4 5.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-5 3.5z' }),
      h('path', { d: 'M19 9.5h1a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-1v3l-3.5-3H13' }))

      return h('div', { className: 'relay-root' },
        h('style', null, STYLE_TEXT),
        h('div', { className: 'relay-head' },
          h('div', { className: 'relay-head-text' },
            h('div', { className: 'relay-title' }, '权限管理'),
            h('div', { className: 'relay-desc' }, '每个接入的应用单独设级别。各权限级别的含义和给权限的注意事项，点右侧问号。')),
          h('button', {
            type: 'button',
            className: 'relay-help',
            title: helpOpen ? '收起说明' : '查看说明',
            onClick: () => setHelpOpen((open) => !open),
          }, '?')),
        helpOpen ? help : null,
        error ? h('p', { className: 'relay-error' }, error) : null,
        rows.length === 0
          ? h('p', { className: 'relay-empty' }, '还没有外部应用接入。应用第一次调用时会弹出确认框。')
          : h('div', { className: 'relay-table-wrap' },
            h('table', { className: 'relay-table' },
              h('thead', null, h('tr', null,
                h('th', null, '应用'),
                h('th', null, '级别'),
                h('th', null, '凭证'),
                h('th', null, '操作'))),
              h('tbody', null, rows_))),
        h('div', { className: 'relay-row' },
          h('div', { className: 'relay-row-icon' }, chatIcon),
          h('div', { className: 'relay-row-text' },
            h('div', { className: 'relay-row-title' },
              'AGENT 通信',
              h('span', { className: 'relay-badge' }, '实验性')),
            h('div', { className: 'relay-row-desc' },
              '允许 agent 通过 relay_sessions / relay_send / relay_result 与其他会话互相发消息。')),
          h('label', { className: 'relay-switch' },
            h('input', {
              type: 'checkbox',
              checked: agentTools === true,
              disabled: busy || agentTools === null,
              onChange: (event) => run('/agent-tools', { enabled: event.currentTarget.checked }),
            }),
            h('span', { className: 'relay-switch-track' }))))
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'relay',
          order: 25,
          label: '应用权限',
        }, RelaySettings))
      },
    }
  },
})
