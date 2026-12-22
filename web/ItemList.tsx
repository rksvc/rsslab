import {
  Button,
  ButtonVariant,
  Card,
  CardList,
  Classes,
  Divider,
  InputGroup,
  Intent,
  Menu,
  MenuDivider,
  MenuItem,
  PopoverNext,
  Spinner,
  usePrevious,
} from '@blueprintjs/core'
import {
  Check,
  ChevronLeft,
  Circle,
  Edit,
  ExternalLink,
  Folder,
  Link,
  MoreHorizontal,
  RotateCw,
  Rss,
  Search,
  Star,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useMyContext } from './Context.tsx'
import FeedEditor from './FeedEditor.tsx'
import RelativeTime from './RelativeTime.tsx'
import TextEditor from './TextEditor.tsx'
import type { Feed, Item, Items } from './types.ts'
import { fromNow, iconSize, menuMiddleware, param, parseFeedLink, xfetch } from './utils.ts'

export default function ItemList() {
  const {
    setFolders,
    setFeeds,
    items,
    setItems,
    status,
    setStatus,
    selectedItemId,
    setSelectedItemId,
    setSelectedItem,

    filter,
    selected,
    setSelected,
    setFeedListRefreshed,
    itemsOutdated,
    setItemsOutdated,
    mobile,

    refreshStats,
    foldersById,
    feedsById,
    foldersWithFeeds,
  } = useMyContext()
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [menuOpen, setMenuOpen] = useState(false)
  const [feedLink, setFeedLink] = useState<string>()
  const timerId = useRef<ReturnType<typeof setTimeout>>(undefined)
  const itemListRef = useRef<HTMLDivElement>(null)

  const query = (searchOverride?: string) => {
    const query: Record<string, string | boolean> = {}
    if (selected) Object.assign(query, selected)
    if (filter !== 'Feeds') query.status = filter.toLowerCase()
    if (filter === 'Unread') query.oldest_first = true
    const searchValue = searchOverride == null ? search : searchOverride
    if (searchValue) query.search = searchValue
    return query
  }
  const updateFeedAttr = async <T extends 'title' | 'feed_link' | 'folder_id'>(
    id: number,
    attrName: T,
    value: Feed[T],
  ) => {
    await xfetch(`api/feeds/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ [attrName]: value ?? -1 }),
    })
    setFeeds(feeds => feeds?.map(feed => (feed.id === id ? { ...feed, [attrName]: value } : feed)))
  }

  const sentryNodeRef = useRef<Element>(undefined)
  const [isIntersecting, setIsIntersecting] = useState(false)
  // https://react.dev/reference/react/useRef#avoiding-recreating-the-ref-contents
  const observer = useRef<IntersectionObserver>(null)
  if (observer.current === null) {
    observer.current = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) setIsIntersecting(true)
    })
  }
  if (!loading && isIntersecting && items?.has_more) {
    setLoading(true)
    // https://github.com/react/react/issues/34131
    void xfetch<Items>(`api/items${param({ ...query(), after: items.list.at(-1)?.id })}`)
      .then(({ list, has_more }) => setItems({ list: [...items.list, ...list], has_more }))
      .finally(() => {
        setLoading(false)
        setIsIntersecting(false)
      })
  }

  const refresh = async () => {
    setSelectedItemId(undefined)
    setSelectedItem(undefined)
    setItemsOutdated(false)
    setItems(undefined)
    setItems(await xfetch<Items>(`api/items${param(query())}`))
    setLoading(false)
    itemListRef.current?.scrollTo(0, 0)
  }
  useEffect(() => {
    // https://github.com/react/react/issues/34905
    // oxlint-disable-next-line react/set-state-in-effect react/exhaustive-effect-dependencies
    void refresh()
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, selected])

  const state = selected?.feed_id == null ? undefined : status?.state.get(selected.feed_id)
  return (
    <div id="item-list">
      <div className="topbar" style={{ gap: 4 }}>
        <Button
          id="show-feeds"
          style={{ display: 'none' }}
          icon={<ChevronLeft size={iconSize} />}
          title="Show Feeds"
          variant={ButtonVariant.MINIMAL}
          onClick={() => setSelected(undefined)}
        />
        <InputGroup
          leftIcon={
            <Search
              style={{ pointerEvents: 'none', alignSelf: 'anchor-center' }}
              className={Classes.ICON}
              size={iconSize}
            />
          }
          size={mobile ? 'large' : 'medium'}
          type="search"
          value={search}
          onValueChange={value => {
            setSearch(value)
            clearTimeout(timerId.current)
            timerId.current = setTimeout(async () => {
              timerId.current = undefined
              setItems(await xfetch<Items>(`api/items${param(query(value))}`))
              setItemsOutdated(false)
            }, 200)
          }}
          fill
        />
        <Button
          icon={
            itemsOutdated ? (
              <RotateCw strokeWidth={1.7} size={iconSize} />
            ) : (
              <Check size={iconSize} />
            )
          }
          title={itemsOutdated ? 'Refresh Outdated' : 'Mark All Read'}
          disabled={filter === 'Starred' && !itemsOutdated}
          variant={ButtonVariant.MINIMAL}
          onClick={async () => {
            if (itemsOutdated) return await refresh()
            const after = items?.list.at(0)?.id
            if (after == null) return
            await xfetch(`api/items${param({ ...query(), after })}`, { method: 'PUT' })
            setItems(
              items =>
                items && {
                  list: items.list.map(item => ({
                    ...item,
                    status: item.status === 'starred' ? 'starred' : 'read',
                  })),
                  has_more: items.has_more,
                },
            )
            if (selectedItemId != null && items?.list.some(item => item.id === selectedItemId))
              setSelectedItem(
                item => item && { ...item, status: item.status === 'starred' ? 'starred' : 'read' },
              )
            await refreshStats(false)
            setItemsOutdated(false)
          }}
        />
        <PopoverNext
          animation="minimal"
          middleware={menuMiddleware}
          onOpening={() => setMenuOpen(true)}
          onClosed={() => setMenuOpen(false)}
          content={
            selected?.feed_id != null
              ? (() => {
                  const feed = feedsById?.get(selected.feed_id)
                  if (!feed) return
                  return (
                    <Menu>
                      {feed.link && (
                        <MenuItem
                          text="Website"
                          intent={Intent.PRIMARY}
                          labelElement={
                            <ExternalLink size={iconSize} style={{ display: 'flex' }} />
                          }
                          icon={<Link size={iconSize} />}
                          target="_blank"
                          href={feed.link}
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <MenuItem
                        text="Feed Link"
                        intent={Intent.PRIMARY}
                        labelElement={<ExternalLink size={iconSize} style={{ display: 'flex' }} />}
                        icon={<Rss size={iconSize} />}
                        target="_blank"
                        href={(() => {
                          const [scheme, url] = parseFeedLink(feed.feed_link)
                          return scheme ? `api/transform/${scheme}${url.search}` : feed.feed_link
                        })()}
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                      />
                      <MenuDivider />
                      <TextEditor
                        menuText="Rename"
                        menuIcon={<Edit size={iconSize} />}
                        defaultValue={feed.title}
                        onConfirm={async title => {
                          if (!title) throw new Error('Feed name is required')
                          await updateFeedAttr(feed.id, 'title', title)
                        }}
                      />
                      <MenuItem
                        text="Change Link"
                        icon={<Edit size={iconSize} />}
                        onClick={() => setFeedLink(feed.feed_link)}
                      />
                      <MenuItem
                        text="Refresh"
                        icon={<RotateCw size={iconSize} />}
                        disabled={!!status?.running}
                        onClick={async () => {
                          await xfetch(`api/feeds/${feed.id}/refresh`, { method: 'POST' })
                          await refreshStats()
                        }}
                      />
                      {foldersWithFeeds?.length ? (
                        <>
                          <MenuDivider title="Move to..." />
                          {[
                            { key: null, text: '--' },
                            ...(foldersWithFeeds ?? []).map(({ id, title }) => ({
                              key: id,
                              text: title,
                            })),
                          ]
                            .filter(({ key }) => key !== feed.folder_id)
                            .map(({ key, text }) => (
                              <MenuItem
                                key={key}
                                text={text}
                                icon={<Folder size={iconSize} />}
                                onClick={async () => {
                                  await updateFeedAttr(feed.id, 'folder_id', key)
                                  setFeedListRefreshed({})
                                }}
                              />
                            ))}
                        </>
                      ) : undefined}
                      <MenuDivider />
                      <Deleter
                        isOpen={menuOpen}
                        onConfirm={async () => {
                          await xfetch(`api/feeds/${feed.id}`, { method: 'DELETE' })
                          setFeeds(feeds => feeds?.filter(f => f.id !== feed.id))
                          setStatus(
                            status =>
                              status && {
                                ...status,
                                state: new Map(
                                  status.state.entries().filter(([id]) => id !== feed.id),
                                ),
                              },
                          )
                          setSelected(feed.folder_id == null ? null : { folder_id: feed.folder_id })
                        }}
                      />
                    </Menu>
                  )
                })()
              : selected?.folder_id != null
                ? (() => {
                    const folder = foldersById?.get(selected.folder_id)
                    if (!folder) return
                    return (
                      <Menu>
                        <TextEditor
                          menuText="Rename"
                          menuIcon={<Edit size={iconSize} />}
                          defaultValue={folder.title}
                          onConfirm={async title => {
                            if (!title) throw new Error('Folder title is required')
                            await xfetch(`api/folders/${folder.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ title }),
                            })
                            setFolders(folders =>
                              folders?.map(f => (f.id === folder.id ? { ...f, title } : f)),
                            )
                          }}
                        />
                        <MenuItem
                          text="Refresh"
                          icon={<RotateCw size={iconSize} />}
                          disabled={!!status?.running}
                          onClick={async () => {
                            await xfetch(`api/folders/${folder.id}/refresh`, { method: 'POST' })
                            await refreshStats()
                          }}
                        />
                        <MenuDivider />
                        <Deleter
                          isOpen={menuOpen}
                          onConfirm={async () => {
                            await xfetch(`api/folders/${folder.id}`, { method: 'DELETE' })
                            const deletedFeeds = new Set<number | string>(
                              folder.feeds.map(feed => feed.id),
                            )
                            setFolders(folders => folders?.filter(f => f.id !== folder.id))
                            setFeeds(feeds => feeds?.filter(feed => !deletedFeeds.has(feed.id)))
                            setStatus(
                              status =>
                                status && {
                                  ...status,
                                  state: new Map(
                                    status.state.entries().filter(([id]) => !deletedFeeds.has(id)),
                                  ),
                                },
                            )
                            setSelected(null)
                          }}
                        />
                      </Menu>
                    )
                  })()
                : undefined
          }
        >
          <Button
            icon={<MoreHorizontal size={iconSize} />}
            variant={ButtonVariant.MINIMAL}
            disabled={!selected}
          />
        </PopoverNext>
      </div>
      <Divider compact />
      <CardList style={{ flexGrow: 1 }} ref={itemListRef} bordered={false}>
        {items?.list.map(item => (
          <CardItem key={item.id} item={item} isSelected={item.id === selectedItemId} />
        ))}
        {(loading || items?.has_more) && (
          <div
            style={{ marginTop: '1em', marginBottom: '.5em' }}
            ref={node => {
              if (node) {
                sentryNodeRef.current = node
                observer.current?.observe(node)
              } else if (sentryNodeRef.current) {
                observer.current?.unobserve(sentryNodeRef.current)
              }
            }}
          >
            <Spinner size={iconSize} />
          </div>
        )}
      </CardList>
      {state?.error && (
        <>
          <Divider compact />
          {state.last_refreshed && (
            <>
              <div style={{ padding: '.3em .8em' }}>
                Last refreshed:{' '}
                <RelativeTime
                  key={state.last_refreshed}
                  date={state.last_refreshed}
                  format={date => fromNow(new Date(date))}
                />
              </div>
              <Divider compact />
            </>
          )}
          <div
            style={{
              padding: '.5em .8em',
              overflowWrap: 'break-word',
              whiteSpace: 'pre-wrap',
              color: 'var(--bp-intent-danger-rest)',
            }}
          >
            {state.error}
          </div>
        </>
      )}
      <FeedEditor
        key={feedLink}
        title="Edit Feed"
        defaultFeedLink={feedLink || ''}
        isOpen={feedLink != null}
        close={() => setFeedLink(undefined)}
        callback={async feedLink => {
          const feedId = selected?.feed_id
          if (feedId == null) throw new Error('No feed is selected')
          if (!feedLink) throw new Error('Feed link is required')
          await updateFeedAttr(feedId, 'feed_link', feedLink)
        }}
      />
    </div>
  )
}

function CardItem({ item, isSelected }: { item: Item; isSelected: boolean }) {
  const { feedsById, selectItem } = useMyContext()
  const prevStatus = usePrevious(item.status)
  return (
    <Card
      style={{ lineHeight: '1.5em' }}
      selected={isSelected}
      interactive
      onClick={async () => !isSelected && (await selectItem(item))}
    >
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', opacity: 0.7 }}>
          <span
            style={{
              transitionDuration: '150ms',
              ...(item.status === 'read'
                ? { width: 0 }
                : { width: 10, marginRight: '.2em', flexShrink: 0 }),
            }}
          >
            {(item.status === 'read' ? prevStatus : item.status) === 'unread' ? (
              <Circle
                width="100%"
                fill="currentColor"
                style={{ display: 'flex', transform: 'scale(0.8)' }}
              />
            ) : (
              <Star width="100%" fill="currentColor" style={{ display: 'flex' }} />
            )}
          </span>
          <small
            style={{
              flexGrow: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {feedsById?.get(item.feed_id)?.title}
          </small>
          <small style={{ whiteSpace: 'nowrap', marginLeft: '.6em' }}>
            <RelativeTime date={item.date} format={date => fromNow(new Date(date), '')} />
          </small>
        </div>
        <span
          // https://tailwindcss.com/docs/line-clamp
          style={{
            marginBottom: '.1em',
            overflowWrap: 'break-word',
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: 3,
          }}
        >
          {item.title || 'untitled'}
        </span>
      </div>
    </Card>
  )
}

function Deleter({ isOpen, onConfirm }: { isOpen: boolean; onConfirm: () => Promise<void> }) {
  const [state, setState] = useState<boolean>()
  const closerRef = useRef<HTMLDivElement>(null)
  if (!isOpen && state === false) setState(undefined)

  return (
    <>
      <MenuItem
        text={`Delete${state === false ? ' (confirm)' : ''}`}
        active={state != null}
        disabled={state}
        icon={state ? <Spinner size={iconSize} /> : <Trash2 size={iconSize} />}
        intent={Intent.DANGER}
        shouldDismissPopover={false}
        onClick={() => {
          if (state === false) {
            setState(true)
            // https://github.com/react/react/issues/34131
            void onConfirm()
              .then(() => closerRef.current?.click())
              .finally(() => setState(undefined))
          } else if (state === undefined) {
            setState(false)
          }
        }}
      />
      <div className={Classes.POPOVER_DISMISS} ref={closerRef} hidden />
    </>
  )
}
