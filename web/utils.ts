import type { Transformer } from './types.ts'

export const iconSize = 16

export const menuMiddleware = { offset: { mainAxis: 8, crossAxis: -70 } } as const

export function cn(...classNames: (string | undefined | null | false)[]) {
  return classNames.filter(Boolean).join(' ')
}

export function fromNow(date: Date, suffix = ' ago') {
  let minutes = (Date.now() - date.getTime()) / 1000 / 60
  const sign = minutes < 0 ? '-' : ''

  minutes = Math.abs(minutes)
  return minutes < 60
    ? `${sign}${Math.round(minutes)}m${suffix}`
    : minutes < 24 * 60
      ? `${sign}${Math.round(minutes / 60)}h${suffix}`
      : minutes < 7 * 24 * 60
        ? `${sign}${Math.round(minutes / (24 * 60))}d${suffix}`
        : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

export function numView(n: number): string {
  return n < 1e3 ? `${n}` : n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : `${(n / 1e6).toFixed(1)}M`
}

export function parseFeedLink(link: string): [Transformer, URL] | [undefined, string] {
  const url = URL.parse(link)
  if (url?.protocol === 'rsslab:') {
    switch (url.host) {
      case 'html':
      case 'json':
      case 'lua':
        return [url.host, url]
    }
  }
  return [undefined, link]
}

export function param(query: Record<string, string | number | boolean | undefined>) {
  const entries = Object.entries(query)
  if (!entries.length) return ''
  return `?${entries
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value!)}`)
    .join('&')}`
}

export async function xfetch<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options)
  const text = await response.text()
  if (response.ok) return text && JSON.parse(text)
  throw new Error(text || `${response.status} ${response.statusText}`)
}
