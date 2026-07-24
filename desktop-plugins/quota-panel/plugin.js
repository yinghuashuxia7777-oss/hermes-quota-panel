// Quota Panel — aggregated API quota & balance for Kimi for Coding, Codex (ChatGPT
// Pro) and DeepSeek, living in the Hermes Desktop window's top-right title bar.
// 余量面板 — Kimi for Coding / Codex(ChatGPT Pro) / DeepSeek 三家余量聚合。
// 入口钉在窗口标题栏右上角（titleBar.right），点击弹出聚合面板。
// 数据来自插件后端 GET /api/plugins/quota-panel/quotas（每 60s 轮询，后端另有 20s 缓存）。
import { haptic, useQuery, Popover, PopoverTrigger, PopoverContent, Codicon, TITLEBAR_AREAS } from '@hermes/plugin-sdk'
import { useState, useRef, useLayoutEffect } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

// ---------------------------------------------------------------------------
// helpers

function pctOf(used, limit) {
  if (!limit) return 0
  return Math.round((used / limit) * 100)
}

function fmtReset(ts) {
  if (!ts) return ''
  const ms = typeof ts === 'number' ? ts * 1000 : Date.parse(ts)
  if (!ms || Number.isNaN(ms)) return ''
  const s = Math.max(0, Math.round((ms - Date.now()) / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.ceil((s % 3600) / 60)
  const txt = d > 0 ? `${d}天${h}小时` : h > 0 ? `${h}小时${m}分` : `${m}分钟`
  return `${txt}后重置`
}

function windowLabelSeconds(s) {
  if (!s) return '窗口'
  if (s >= 604800) return '每周窗口'
  if (s >= 86400) return '每日窗口'
  if (s % 3600 === 0) return `${s / 3600}小时窗口`
  return `${Math.round(s / 60)}分钟窗口`
}

function windowLabelMinutes(m) {
  if (!m) return '窗口'
  if (m >= 1440) return `${Math.round(m / 1440)}天窗口`
  if (m % 60 === 0) return `${m / 60}小时窗口`
  return `${m}分钟窗口`
}

const MEMBERSHIP_LABELS = { LEVEL_ADVANCED: '高级版', LEVEL_BASIC: '基础版', LEVEL_FREE: '免费版' }
const PLAN_LABELS = { pro: 'Pro', team: 'Team', plus: 'Plus', business: 'Business', free: 'Free' }

function membershipLabel(level) {
  return MEMBERSHIP_LABELS[level] || level || ''
}

function planLabel(plan) {
  return PLAN_LABELS[plan] || plan || ''
}

// ---------------------------------------------------------------------------
// atoms of UI

function Bar({ pct }) {
  const p = Math.min(100, Math.max(0, pct))
  const color = p >= 90 ? 'var(--ui-red)' : p >= 70 ? 'var(--ui-accent-secondary)' : 'var(--ui-accent)'
  return jsx('div', {
    className: 'h-1 w-full overflow-hidden rounded-full bg-(--ui-bg-tertiary)',
    children: jsx('div', {
      className: 'h-full rounded-full transition-all',
      style: { width: `${p}%`, background: color }
    })
  })
}

function QuotaRow({ label, valueText, pct, reset }) {
  return jsxs('div', {
    className: 'flex flex-col gap-1',
    children: [
      jsxs('div', {
        className: 'flex items-baseline justify-between text-[0.6875rem]',
        children: [
          jsx('span', { className: 'text-(--ui-text-tertiary)', children: label }),
          jsx('span', { className: 'font-medium text-(--ui-text-secondary)', children: valueText })
        ]
      }),
      jsx(Bar, { pct }),
      reset
        ? jsx('div', { className: 'text-[0.625rem] text-(--ui-text-quaternary)', children: reset })
        : null
    ]
  })
}

function Card({ title, badge, badgeRed, error, children }) {
  return jsxs('div', {
    className: 'flex flex-col gap-2 rounded-md border border-(--ui-stroke-tertiary) p-2.5',
    children: [
      jsxs('div', {
        className: 'flex items-center justify-between',
        children: [
          jsx('span', { className: 'text-xs font-medium text-(--ui-text-primary)', children: title }),
          badge
            ? jsx('span', {
                className: `rounded border px-1 py-px text-[0.625rem] ${badgeRed ? 'border-(--ui-red) text-(--ui-red)' : 'border-(--ui-stroke-tertiary) text-(--ui-text-tertiary)'}`,
                children: badge
              })
            : null
        ]
      }),
      error
        ? jsx('div', { className: 'text-[0.6875rem] leading-relaxed text-(--ui-red)', children: `查询失败：${error}` })
        : jsx('div', { className: 'flex flex-col gap-2.5', children })
    ]
  })
}

// ---------------------------------------------------------------------------
// provider cards

function KimiCard({ d }) {
  if (!d || !d.ok) return jsx(Card, { title: 'Kimi for Coding', error: (d && d.error) || '无数据' })
  const rows = []
  ;(d.windows || []).forEach(w => {
    rows.push(jsx(QuotaRow, {
      key: `w${w.minutes}`,
      label: windowLabelMinutes(w.minutes),
      valueText: `剩 ${w.remaining} / ${w.limit}`,
      pct: pctOf(w.used, w.limit),
      reset: fmtReset(w.reset_at)
    }))
  })
  if (d.weekly && d.weekly.limit) {
    rows.push(jsx(QuotaRow, {
      key: 'weekly',
      label: '每周限额',
      valueText: `剩 ${d.weekly.remaining} / ${d.weekly.limit}`,
      pct: pctOf(d.weekly.used, d.weekly.limit),
      reset: fmtReset(d.weekly.reset_at)
    }))
  }
  return jsx(Card, { title: 'Kimi for Coding', badge: membershipLabel(d.membership), children: rows })
}

function CodexCard({ d }) {
  if (!d || !d.ok) return jsx(Card, { title: 'Codex · ChatGPT', error: (d && d.error) || '无数据' })
  const rows = []
  if (d.primary) {
    rows.push(jsx(QuotaRow, {
      key: 'primary',
      label: windowLabelSeconds(d.primary.window_seconds),
      valueText: `剩余 ${100 - d.primary.used_percent}%`,
      pct: d.primary.used_percent,
      reset: fmtReset(d.primary.reset_at)
    }))
  }
  if (d.secondary) {
    rows.push(jsx(QuotaRow, {
      key: 'secondary',
      label: windowLabelSeconds(d.secondary.window_seconds),
      valueText: `剩余 ${100 - d.secondary.used_percent}%`,
      pct: d.secondary.used_percent,
      reset: fmtReset(d.secondary.reset_at)
    }))
  }
  ;(d.extra || []).forEach((x, i) => {
    if (!x.primary) return
    rows.push(jsx('div', {
      key: `x${i}`,
      className: 'flex items-center justify-between text-[0.625rem] text-(--ui-text-quaternary)',
      children: [
        jsx('span', { children: x.name }),
        jsx('span', { children: `已用 ${x.primary.used_percent}% · ${fmtReset(x.primary.reset_at)}` })
      ]
    }))
  })
  if (d.credits && d.credits.has_credits) {
    rows.push(jsx('div', {
      key: 'credits',
      className: 'text-[0.625rem] text-(--ui-text-quaternary)',
      children: `Credits 余额：${d.credits.balance}`
    }))
  }
  return jsx(Card, {
    title: `Codex · ChatGPT ${planLabel(d.plan)}`,
    badge: d.limit_reached ? '已达上限' : '',
    badgeRed: !!d.limit_reached,
    children: rows
  })
}

function DeepseekCard({ d }) {
  if (!d || !d.ok) return jsx(Card, { title: 'DeepSeek', error: (d && d.error) || '无数据' })
  const low = parseFloat(d.total) < 10
  return jsx(Card, {
    title: 'DeepSeek',
    badge: low ? '余额不足' : (d.available ? 'API 可用' : 'API 不可用'),
    badgeRed: low || !d.available,
    children: jsxs('div', {
      className: 'flex items-baseline gap-1.5 py-1',
      children: [
        jsx('span', { className: `text-xl font-semibold ${low ? 'text-(--ui-red)' : 'text-(--ui-text-primary)'}`, children: `¥ ${d.total}` }),
        jsx('span', { className: 'text-[0.625rem] text-(--ui-text-quaternary)', children: d.currency || 'CNY' })
      ]
    })
  })
}

// ---------------------------------------------------------------------------
// panel

function BackendDown({ onRetry }) {
  return jsxs('div', {
    className: 'flex flex-col gap-2 p-1',
    children: [
      jsxs('div', {
        className: 'flex items-start gap-2 text-[0.6875rem] leading-relaxed text-(--ui-text-secondary)',
        children: [
          jsx(Codicon, { name: 'warning', className: 'mt-px shrink-0' }),
          jsx('span', {
            children: '余量服务还没加载（插件后端在 Hermes 应用启动时挂载）。请 ⌘Q 退出 Hermes 再重新打开，然后点「重试」。'
          })
        ]
      }),
      jsx('div', {
        children: jsx('button', {
          type: 'button',
          className: 'rounded-md border border-(--ui-stroke-secondary) px-2 py-1 text-[0.6875rem] text-(--ui-text-secondary) hover:bg-(--ui-control-hover-background)',
          onClick: onRetry,
          children: '重试'
        })
      })
    ]
  })
}

function QuotaEntry({ ctx }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  // Position by MEASUREMENT, not by rem math: the slot's own clearance calc
  // under-reserves (reserves 4 system controls, the cluster renders 5), and at
  // 160% UI zoom any hardcoded rem guess is wrong anyway. Find the system
  // cluster by STRUCTURE (a fixed strip in the titlebar band holding >=3
  // buttons — splash overlays and menus never match), then solve the margin
  // analytically from the chip's current offset: fully idempotent, immune to
  // repeat calls, zoom levels and layout changes.
  useLayoutEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return undefined
    const GAP_PX = 24 // ≈1cm at 160% zoom
    const findCluster = () =>
      [...document.querySelectorAll('div')].find(el => {
        if (getComputedStyle(el).position !== 'fixed') return false
        const r = el.getBoundingClientRect()
        return r.top >= 0 && r.top < 100 && r.width > 60 && r.width < 600 &&
          el.querySelectorAll('button').length >= 3
      })
    const adjust = () => {
      const cluster = findCluster()
      if (!cluster) {
        wrap.style.marginRight = '' // fall back to the class margin
        return
      }
      const cur = parseFloat(getComputedStyle(wrap).marginRight) || 0
      const chipRightAtZeroMargin = wrap.getBoundingClientRect().right + cur
      const target = chipRightAtZeroMargin - (cluster.getBoundingClientRect().left - GAP_PX)
      wrap.style.marginRight = `${Math.min(600, Math.max(0, target))}px`
    }
    adjust()
    const t1 = window.setTimeout(adjust, 400)
    const t2 = window.setTimeout(adjust, 1800)
    window.addEventListener('resize', adjust)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.removeEventListener('resize', adjust)
    }
  }, [])

  const q = useQuery({
    queryKey: ['quota-panel', 'quotas'],
    queryFn: () => ctx.rest('/quotas', { timeoutMs: 35000 }),
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
    retry: 1,
    staleTime: 15000
  })

  const d = q.data
  const attention = !!d && (
    (d.codex && d.codex.ok && d.codex.limit_reached) ||
    (d.kimi && d.kimi.ok && (d.kimi.windows || []).some(w => w.limit && w.remaining / w.limit <= 0.1)) ||
    (d.deepseek && d.deepseek.ok && parseFloat(d.deepseek.total) < 10) ||
    ['kimi', 'codex', 'deepseek'].some(k => d[k] && !d[k].ok)
  )

  const updatedText = d && d.fetched_at
    ? `更新于 ${new Date(d.fetched_at * 1000).toLocaleTimeString('zh-CN', { hour12: false })}`
    : ''

  let content
  if (q.isError) {
    content = jsx(BackendDown, {
      onRetry: () => { q.refetch().catch(() => undefined) }
    })
  } else if (!d) {
    content = jsx('div', { className: 'p-2 text-[0.6875rem] text-(--ui-text-tertiary)', children: '加载中…' })
  } else {
    content = jsxs('div', {
      className: 'flex flex-col gap-2',
      children: [
        jsxs('div', {
          className: 'flex items-center justify-between px-0.5',
          children: [
            jsx('span', { className: 'text-[0.625rem] text-(--ui-text-quaternary)', children: updatedText }),
            jsxs('button', {
              type: 'button',
              title: '刷新',
              className: 'flex items-center gap-1 rounded px-1 py-0.5 text-[0.625rem] text-(--ui-text-tertiary) hover:bg-(--ui-control-hover-background)',
              onClick: () => { haptic('tap'); q.refetch().catch(() => undefined) },
              children: [jsx(Codicon, { name: 'refresh' }), jsx('span', { children: '刷新' })]
            })
          ]
        }),
        jsx(KimiCard, { d: d.kimi }),
        jsx(CodexCard, { d: d.codex }),
        jsx(DeepseekCard, { d: d.deepseek })
      ]
    })
  }

  // Fallback margin before/without measurement (see useLayoutEffect above).
  return jsx('div', {
    ref: wrapRef,
    className: 'mr-12',
    children: jsxs(Popover, {
      open,
      onOpenChange: v => { setOpen(v); if (v) haptic('tap') },
      children: [
      jsxs(PopoverTrigger, {
        asChild: true,
        children: jsxs('button', {
          type: 'button',
          title: '余量面板',
          className: 'flex items-center gap-1 rounded px-1.5 py-0.5 text-[0.6875rem] text-(--ui-text-tertiary) hover:bg-(--ui-control-hover-background) hover:text-(--ui-text-secondary)',
          children: [
            jsx(Codicon, { name: 'gauge' }),
            jsx('span', { children: '余量' }),
            attention
              ? jsx('span', { className: 'inline-block size-1.5 rounded-full', style: { background: 'var(--ui-red)' } })
              : null
          ]
        })
      }),
      jsx(PopoverContent, { align: 'end', sideOffset: 8, className: 'w-80', children: content })
      ]
    })
  })
}

export default {
  id: 'quota-panel',
  name: '余量面板',
  register(ctx) {
    ctx.register({
      id: 'entry',
      area: TITLEBAR_AREAS.right,
      order: 100,
      render: () => jsx(QuotaEntry, { ctx })
    })
  }
}
