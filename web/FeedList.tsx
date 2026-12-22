import {
  Button,
  ButtonGroup,
  ButtonVariant,
  Classes,
  Colors,
  Divider,
  FileInput,
  Intent,
  Menu,
  MenuDivider,
  MenuItem,
  NumericInput,
  PopoverNext,
  PopoverNextPlacement,
  Spinner,
  Tree,
  usePrevious,
  type TreeNodeInfo,
} from '@blueprintjs/core'
import { SiX } from '@icons-pack/react-simple-icons'
import {
  AlertCircle,
  Circle,
  Download,
  Edit,
  Menu as MenuIcon,
  Moon,
  MoreHorizontal,
  Plus,
  RotateCw,
  Star,
  Sun,
  SunMoon,
  Upload,
} from 'lucide-react'
import { type CSSProperties, type RefObject, useRef, useState } from 'react'

import { useMyContext } from './Context.tsx'
import CustomFeedIcon from './CustomFeedIcon.tsx'
import FeedEditor from './FeedEditor.tsx'
import FeedIcon from './FeedIcon.tsx'
import RelativeTime from './RelativeTime.tsx'
import TextEditor from './TextEditor.tsx'
import { Theme, type Feed, type FeedState, type Folder, type Selected } from './types.ts'
import { fromNow, iconSize, menuMiddleware, xfetch } from './utils.ts'

const statusBarIconStyle = { marginLeft: 10, marginRight: 8 } as const satisfies CSSProperties
const statusBarStyle = {
  display: 'flex',
  alignItems: 'center',
  padding: '.4em',
  overflowWrap: 'break-word',
} as const satisfies CSSProperties

export default function FeedList() {
  const {
    setFolders,
    feeds,
    xUsers,
    status,
    settings,
    setSettings,

    filter,
    setFilter,
    selected,
    setSelected,
    feedListRefreshed,

    refreshFeeds,
    refreshStats,
    feedsOutsideFolders,
    foldersWithFeeds,
  } = useMyContext()
  const [newFeedDialogOpen, setNewFeedDialogOpen] = useState(false)
  const refreshRateRef = useRef<HTMLInputElement>(null)
  const opmlFormRef = useRef<HTMLFormElement>(null)
  const menuCloserRef = useRef<HTMLDivElement>(null)

  const secondaryLabel = (state?: FeedState) =>
    filter === 'Unread' ? (
      state?.unread.toString()
    ) : filter === 'Starred' ? (
      state?.starred.toString()
    ) : state?.error ? (
      <span title={state.error}>
        <AlertCircle size={iconSize} style={{ display: 'flex' }} />
      </span>
    ) : undefined
  const feed = (feed: Feed) =>
    ({
      id: `feed:${feed.id}`,
      isSelected: selected?.feed_id === feed.id,
      secondaryLabel: secondaryLabel(status?.state.get(feed.id)),
      nodeData: { feed_id: feed.id },
      icon: <FeedIcon feed={feed} />,
      label: (
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }} title={feed.title}>
          {feed.title || 'untitled'}
        </span>
      ),
    }) satisfies TreeNodeInfo<Selected>
  const setExpanded = (isExpanded: boolean) => async (node: TreeNodeInfo<Selected>) => {
    const id = node.nodeData?.folder_id
    if (id == null) return
    setFolders(folders =>
      folders?.map(folder => (folder.id === id ? { ...folder, is_expanded: isExpanded } : folder)),
    )
    await xfetch(`api/folders/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_expanded: isExpanded }),
    })
  }

  const folderStats = new Map(
    foldersWithFeeds?.map(folder => [
      folder.id,
      {
        starred: folder.feeds.reduce(
          (acc, feed) => acc + (status?.state.get(feed.id)?.starred ?? 0),
          0,
        ),
        unread: folder.feeds.reduce(
          (acc, feed) => acc + (status?.state.get(feed.id)?.unread ?? 0),
          0,
        ),
      },
    ]),
  )
  const totalUnread = status?.state
    .values()
    .reduce((acc, state) => acc + state.unread, 0)
    .toString()
  const totalStarred = status?.state
    .values()
    .reduce((acc, state) => acc + state.starred, 0)
    .toString()
  const errorCount = status?.state
    .entries()
    .filter(([key]) => typeof key === 'number')
    .reduce((acc, [, state]) => acc + (state.error ? 1 : 0), 0)

  const computedHiddenFeeds =
    filter === 'Feeds' || filter === 'X'
      ? undefined
      : new Set<number>(
          feeds
            ?.map(({ id }) => id)
            .filter(
              id =>
                selected?.feed_id !== id &&
                !(filter === 'Unread'
                  ? status?.state.get(id)?.unread
                  : status?.state.get(id)?.starred),
            ),
        )
  const prevFilter = usePrevious(filter)
  const prevSelected = usePrevious(selected)
  const prevRefreshed = usePrevious(feedListRefreshed)
  const [prevHiddenFeeds, setPrevHiddenFeeds] = useRefEscaped<Set<number> | undefined>()
  const hiddenFeeds =
    filter !== prevFilter || selected !== prevSelected || feedListRefreshed !== prevRefreshed
      ? computedHiddenFeeds
      : prevHiddenFeeds
  setPrevHiddenFeeds(hiddenFeeds)
  const hiddenFolders =
    hiddenFeeds &&
    new Set<number>(
      foldersWithFeeds
        ?.filter(
          ({ id, feeds }) =>
            id !== selected?.folder_id &&
            !new Set(feeds.map(({ id }) => id)).difference(hiddenFeeds).size,
        )
        .map(({ id }) => id),
    )

  return (
    <div id="feed-list">
      <div className="topbar" style={{ justifyContent: 'space-between' }}>
        <Button
          icon={
            settings.theme === Theme.Auto ? (
              <SunMoon
                stroke={Colors.ORANGE4}
                filter={`drop-shadow(0 0 1px ${Colors.ORANGE5})`}
                size={iconSize}
              />
            ) : settings.theme === Theme.Light ? (
              <Sun
                fill={Colors.ORANGE5}
                stroke={Colors.ORANGE4}
                filter={`drop-shadow(0 0 1px ${Colors.ORANGE5})`}
                size={iconSize}
              />
            ) : (
              <Moon
                stroke={Colors.ORANGE4}
                filter={`drop-shadow(0 0 0.5px ${Colors.ORANGE5})`}
                size={iconSize}
              />
            )
          }
          onClick={async () => {
            const theme =
              settings.theme === Theme.Auto
                ? Theme.Light
                : settings.theme === Theme.Light
                  ? Theme.Dark
                  : Theme.Auto
            await xfetch('api/settings', { method: 'PUT', body: JSON.stringify({ theme }) })
            setSettings(settings => ({ ...settings, theme }))
          }}
          variant={ButtonVariant.MINIMAL}
        />
        <ButtonGroup variant={ButtonVariant.OUTLINED}>
          {(
            [
              { value: 'Unread', title: 'Unread', icon: <Circle size={iconSize} /> },
              { value: 'Feeds', title: 'All', icon: <MenuIcon size={iconSize} /> },
              { value: 'Starred', title: 'Starred', icon: <Star size={iconSize} /> },
              { value: 'X', title: 'X', icon: <SiX size={iconSize - 4} /> },
            ] as const
          ).map(({ value, title, icon }) => (
            <Button
              key={value}
              className="filter"
              intent={Intent.PRIMARY}
              icon={icon}
              title={title}
              active={value === filter}
              onClick={() =>
                setFilter(prev => {
                  if (prev === 'X' || value === 'X') setSelected(null)
                  return value
                })
              }
            />
          ))}
        </ButtonGroup>
        <PopoverNext
          animation="minimal"
          middleware={menuMiddleware}
          content={
            <Menu>
              <MenuItem
                text="New Feed"
                icon={<Plus size={iconSize} />}
                onClick={() => setNewFeedDialogOpen(true)}
              />
              <TextEditor
                menuText="New X Feed"
                menuIcon={<Plus size={iconSize} />}
                placeholder="Username"
                onConfirm={async id => {
                  if (!id) throw new Error('Username is required')
                  await xfetch('api/x_users', { method: 'POST', body: JSON.stringify({ id }) })
                  await refreshFeeds()
                  setFilter('X')
                  setSelected({ x_id: id })
                }}
              />
              <TextEditor
                menuText="New Folder"
                menuIcon={<Plus size={iconSize} />}
                placeholder="Folder title"
                onConfirm={async title => {
                  if (!title) throw new Error('Folder title is required')
                  const folder = await xfetch<Folder>('api/folders', {
                    method: 'POST',
                    body: JSON.stringify({ title }),
                  })
                  await refreshFeeds()
                  setSelected({ folder_id: folder.id })
                }}
              />
              <MenuDivider
                className="last-refreshed"
                title={
                  status?.last_refreshed ? (
                    <small>
                      Last refreshed:{' '}
                      <RelativeTime
                        date={status.last_refreshed}
                        format={date => fromNow(new Date(date))}
                      />
                    </small>
                  ) : undefined
                }
              />
              <MenuItem
                text="Refresh Feeds"
                icon={<RotateCw size={iconSize} />}
                disabled={!!status?.running}
                onClick={async () => {
                  await xfetch('api/feeds/refresh', { method: 'POST' })
                  await refreshStats()
                }}
              />
              <RefreshRateEditor
                defaultValue={settings?.refresh_rate}
                inputRef={refreshRateRef}
                onConfirm={async () => {
                  if (!refreshRateRef.current) return
                  const refreshRate = +refreshRateRef.current.value
                  await xfetch('api/settings', {
                    method: 'PUT',
                    body: JSON.stringify({ refresh_rate: refreshRate }),
                  })
                  setSettings(settings => settings && { ...settings, refresh_rate: refreshRate })
                }}
              />
              <MenuDivider />
              <form ref={opmlFormRef}>
                <FileInput
                  style={{ display: 'none' }}
                  inputProps={{ name: 'opml', id: 'opml-import' }}
                  onInputChange={async () => {
                    if (!opmlFormRef.current) return
                    await xfetch('api/opml/import', {
                      method: 'POST',
                      body: new FormData(opmlFormRef.current),
                    })
                    menuCloserRef.current?.click()
                    await Promise.all([refreshFeeds(), refreshStats()])
                  }}
                />
                <label htmlFor="opml-import">
                  <MenuItem
                    text="Import OPML File"
                    icon={<Download size={iconSize} />}
                    shouldDismissPopover={false}
                  />
                </label>
                <div className={Classes.POPOVER_DISMISS} ref={menuCloserRef} />
              </form>
              <MenuItem
                text="Export OPML File"
                href="api/opml/export"
                icon={<Upload size={iconSize} />}
              />
            </Menu>
          }
        >
          <Button icon={<MoreHorizontal size={iconSize} />} variant={ButtonVariant.MINIMAL} />
        </PopoverNext>
      </div>
      <Divider compact />
      <Tree<Selected>
        contents={[
          {
            id: '',
            label: `All ${filter === 'X' ? 'X Users' : filter}`,
            isSelected: selected === null,
            secondaryLabel:
              filter === 'Unread' ? totalUnread : filter === 'Starred' ? totalStarred : undefined,
            nodeData: null,
          },
          ...(filter === 'X'
            ? (xUsers ?? []).map(user => ({
                id: `x:${user.id}`,
                isSelected: selected?.x_id === user.id,
                secondaryLabel: secondaryLabel(status?.state.get(user.id)),
                nodeData: { x_id: user.id },
                icon: <CustomFeedIcon src={user.avatar_url} />,
                label: (
                  <span
                    style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                    title={`${user.name} (@${user.id})`}
                  >
                    {user.name} (@{user.id})
                  </span>
                ),
              }))
            : [
                ...(feedsOutsideFolders ?? [])
                  .filter(({ id }) => !hiddenFeeds?.has(id))
                  .map(f => feed(f)),
                ...(foldersWithFeeds ?? [])
                  .filter(({ id }) => !hiddenFolders?.has(id))
                  .map(
                    folder =>
                      ({
                        id: `folder:${folder.id}`,
                        label: (
                          <span
                            style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
                            title={folder.title}
                          >
                            {folder.title || 'untitled'}
                          </span>
                        ),
                        isExpanded: folder.is_expanded,
                        isSelected: selected?.folder_id === folder.id,
                        childNodes: folder.feeds
                          .filter(({ id }) => !hiddenFeeds?.has(id))
                          .map(f => feed(f)),
                        secondaryLabel: secondaryLabel(folderStats.get(folder.id)),
                        nodeData: { folder_id: folder.id },
                      }) satisfies TreeNodeInfo,
                  ),
              ]),
        ]}
        onNodeExpand={setExpanded(true)}
        onNodeCollapse={setExpanded(false)}
        onNodeClick={node =>
          JSON.stringify(selected) !== JSON.stringify(node.nodeData) && setSelected(node.nodeData)
        }
      />
      {filter === 'X' ? undefined : status?.running ? (
        <>
          <Divider compact />
          <div style={statusBarStyle}>
            <Spinner style={statusBarIconStyle} size={iconSize} />
            Refreshing ({status.running} left)
          </div>
        </>
      ) : errorCount ? (
        <>
          <Divider compact />
          <div style={statusBarStyle}>
            <AlertCircle style={statusBarIconStyle} size={iconSize} />
            {errorCount} feed{errorCount === 1 ? ' has an error' : 's have errors'}
          </div>
        </>
      ) : undefined}
      <FeedEditor
        title="New Feed"
        defaultFeedLink=""
        isOpen={newFeedDialogOpen}
        close={() => setNewFeedDialogOpen(false)}
        showFolderSelector
        callback={async (feedLink, folderId) => {
          const feed = await xfetch<Feed>('api/feeds', {
            method: 'POST',
            body: JSON.stringify({ url: feedLink, folder_id: folderId }),
          })
          await Promise.all([refreshFeeds(), refreshStats()])
          setSelected({ feed_id: feed.id })
        }}
      />
    </div>
  )
}

function RefreshRateEditor({
  inputRef,
  defaultValue,
  onConfirm,
}: {
  defaultValue?: number
  inputRef: RefObject<HTMLInputElement | null>
  onConfirm: () => Promise<void>
}) {
  const [loading, setLoading] = useState(false)
  const closerRef = useRef<HTMLDivElement>(null)
  const confirm = () => {
    setLoading(true)
    // https://github.com/react/react/issues/34131
    void onConfirm()
      .then(() => closerRef.current?.click())
      .finally(() => setLoading(false))
  }

  return (
    <PopoverNext
      animation="minimal"
      usePortal={false}
      placement={PopoverNextPlacement.RIGHT}
      middleware={{ offset: { mainAxis: 4 } }}
      content={
        <>
          <div style={{ display: 'flex' }}>
            <NumericInput
              defaultValue={defaultValue}
              inputRef={inputRef}
              buttonPosition="none"
              min={0}
              stepSize={30}
              minorStepSize={1}
              majorStepSize={60}
              disabled={loading}
              style={{
                width: '6em',
                borderBottomLeftRadius: 0,
                borderTopRightRadius: 0,
                borderBottomRightRadius: 0,
              }}
              onKeyDown={evt => evt.key === 'Enter' && confirm()}
            />
            <span id="min">min</span>
          </div>
          <Button
            loading={loading}
            intent={Intent.PRIMARY}
            text="Save"
            onClick={confirm}
            style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
            fill
          />
          <div className={Classes.POPOVER_DISMISS} ref={closerRef} />
        </>
      }
      onOpening={node => node.querySelector<HTMLInputElement>(`.${Classes.INPUT}`)?.focus()}
    >
      <MenuItem
        text="Change Refresh Rate"
        icon={<Edit size={iconSize} />}
        shouldDismissPopover={false}
      />
    </PopoverNext>
  )
}

function useRefEscaped<T>() {
  const ref = useRef<T>(undefined)
  // oxlint-disable-next-line react/refs
  return [ref.current, (value: T) => (ref.current = value)] as const
}
