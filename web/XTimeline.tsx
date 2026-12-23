import {
  AnchorButton,
  Button,
  ButtonGroup,
  ButtonVariant,
  Divider,
  Intent,
  Spinner,
} from '@blueprintjs/core'
import {
  ChartColumnIncreasing,
  ExternalLink,
  Heart,
  MessageSquare,
  MessageSquareShare,
  Trash2,
  X,
} from 'lucide-react'
import { CSSProperties, JSX, useEffect, useRef, useState } from 'react'

import { useMyContext } from './Context.tsx'
import RelativeTime from './RelativeTime.tsx'
import type { XStatus, XMedia, XPublisher } from './types.ts'
import { fromNow, iconSize, numView, xfetch } from './utils.ts'

const vGap = { display: 'flex', flexDirection: 'column', gap: '.3em' } satisfies CSSProperties

export default function XTimeline() {
  const { selected, setSelected, xUsers, refreshFeeds, refreshStats } = useMyContext()
  const tweetsRef = useRef<HTMLDivElement>(null)
  const [deletionState, setDeletionState] = useState<boolean>()
  const [threads, setThreads] = useState<XStatus[][]>([])
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setDeletionState(undefined)
    setThreads([])
    if (selected !== undefined)
      xfetch<XStatus[][]>(`api/tweets${selected?.x_id != null ? `?id=${selected.x_id}` : ''}`)
        .then(setThreads)
        .then(() => tweetsRef.current?.scrollTo(0, 0))
  }, [selected])
  const subscribed = new Set(xUsers?.map(user => user.id))

  return (
    <div id="timeline">
      <ButtonGroup className="topbar" style={{ gap: 4 }} variant={ButtonVariant.MINIMAL}>
        {selected?.x_id != null && (
          <>
            <AnchorButton
              icon={<ExternalLink size={iconSize} />}
              text="Profile"
              title="Open Profile"
              href={`https://x.com/${selected.x_id}`}
              target="_blank"
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
            />
            <Button
              icon={deletionState ? <Spinner size={iconSize} /> : <Trash2 size={iconSize} />}
              text={`Delete${deletionState === false ? ' (confirm)' : ''}`}
              title="Delete User"
              disabled={deletionState}
              intent={Intent.DANGER}
              onClick={() => {
                if (deletionState === false) {
                  setDeletionState(true)
                  // https://github.com/react/react/issues/34131
                  xfetch(`api/x_users/${selected.x_id}`, { method: 'DELETE' })
                    .then(() => Promise.all([refreshFeeds(), refreshStats()]))
                    .then(() => setSelected(null))
                    .finally(() => setDeletionState(undefined))
                } else if (deletionState === undefined) {
                  setDeletionState(false)
                }
              }}
            />
          </>
        )}
        <div style={{ flexGrow: 1 }} />
        <Button
          icon={<X size={iconSize} />}
          title="Close Timeline"
          variant={ButtonVariant.MINIMAL}
          onClick={() => setSelected(undefined)}
        />
      </ButtonGroup>
      <Divider compact />
      <div id="tweets" ref={tweetsRef} style={{ overflow: 'auto', overflowWrap: 'anywhere' }}>
        {threads.map((tweets, i) => (
          <div key={tweets.at(-1)?.id}>
            <div style={{ display: 'flex', flexDirection: 'column', padding: '1em', gap: '1em' }}>
              {tweets.map(tweet => (
                <div
                  key={tweet.id}
                  style={{
                    display: 'flex',
                    gap: '.5em',
                    color:
                      !tweet.author || subscribed.has(tweet.author.id)
                        ? undefined
                        : 'rgb(from currentColor r g b / 70%)',
                  }}
                >
                  {tweet.author ? (
                    <>
                      <img
                        src={tweet.author.avatar_url}
                        alt="avatar"
                        style={{ borderRadius: '50%', width: 40, height: 40 }}
                      />
                      <div style={{ ...vGap, flexGrow: 1 }}>
                        <div style={{ display: 'flex', gap: '.3em' }}>
                          <b>{tweet.author.name}</b>
                          <a
                            href={`https://x.com/${tweet.author.id}`}
                            target="_blank"
                            style={{ color: 'inherit', opacity: '0.85' }}
                          >
                            @{tweet.author.id}
                          </a>
                          ·
                          <a
                            href={`https://x.com/${tweet.author.id}/status/${tweet.id}`}
                            target="_blank"
                            style={{ color: 'inherit', opacity: '0.85' }}
                          >
                            <RelativeTime
                              date={tweet.created_at}
                              format={date => fromNow(new Date(date), '')}
                            />
                          </a>
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>
                          <Tweet text={tweet.text} />
                        </div>
                        <MediaAndQuote tweet={tweet} />
                        <div
                          style={{
                            display: 'flex',
                            opacity: '0.8',
                            justifyContent: 'space-between',
                            marginTop: '.2em',
                          }}
                        >
                          {(
                            [
                              { key: 'replies', icon: <MessageSquare size="1em" /> },
                              { key: 'reposts', icon: <MessageSquareShare size="1em" /> },
                              { key: 'likes', icon: <Heart size="1em" /> },
                              { key: 'views', icon: <ChartColumnIncreasing size="1em" /> },
                            ] as const
                          ).map(({ key, icon }) => (
                            <span
                              key={key}
                              style={{ display: 'flex', alignItems: 'center', gap: '.3em' }}
                            >
                              {icon}
                              <span>{numView(tweet[key])}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <Callout text={tweet.text} />
                  )}
                </div>
              ))}
            </div>
            {i !== threads.length - 1 && <Divider compact />}
          </div>
        ))}
      </div>
    </div>
  )
}

function Callout({ text }: { text: string }) {
  return (
    <div
      style={{
        width: '100%',
        padding: '1em',
        borderRadius: 'var(--bp-surface-border-radius)',
        color: 'rgb(from currentColor r g b / 0.7)',
        backgroundColor: 'var(--bg-hover)',
      }}
    >
      {text}
    </div>
  )
}

function Tweet({ text }: { text: string }) {
  const re = /(@(\w+))|(https?:\/\/\S+)/g
  const elems: (string | JSX.Element)[] = []
  let last = 0
  let result: RegExpExecArray | null
  while ((result = re.exec(text)) !== null) {
    const before = text.slice(last, result.index)
    if (before) elems.push(before)
    last = result.index + result[0].length
    elems.push(
      <a
        key={result.index}
        href={result[0].startsWith('@') ? `https://x.com/${result[2]}` : result[0]}
        target="_blank"
      >
        {result[0]}
      </a>,
    )
  }
  const after = text.slice(last)
  if (after) elems.push(after)
  return <>{elems}</>
}

function InlineUser({
  id,
  name,
  avatarUrl,
  tweet,
}: {
  id: string
  name: string
  avatarUrl: string
  tweet?: XStatus
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.3em' }}>
      <img src={avatarUrl} alt="avatar" style={{ borderRadius: '50%', width: 20, height: 20 }} />
      <b>{name}</b>
      <a href={`https://x.com/${id}`} target="_blank" style={{ color: 'inherit', opacity: '0.85' }}>
        @{id}
      </a>
      {tweet && (
        <>
          ·
          <a
            href={`https://x.com/${id}/status/${tweet.id}`}
            target="_blank"
            style={{ color: 'inherit', opacity: '0.85' }}
          >
            <RelativeTime date={tweet.created_at} format={date => fromNow(new Date(date), '')} />
          </a>
        </>
      )}
    </div>
  )
}

function MediaAndQuote({ tweet }: { tweet: XStatus }) {
  const mediaWithoutPublisher: XMedia[] = []
  const publisherToMedia = new Map<string, [XPublisher, XMedia[]]>()
  for (const m of tweet.media ?? []) {
    if (m.publisher == null) {
      mediaWithoutPublisher.push(m)
    } else {
      let value = publisherToMedia.get(m.publisher.screen_name)
      if (!value) publisherToMedia.set(m.publisher.screen_name, (value = [m.publisher, []]))
      value[1].push(m)
    }
  }
  const media = [...publisherToMedia.values()]

  return (
    <>
      {mediaWithoutPublisher.length ? <Media media={mediaWithoutPublisher} /> : undefined}
      {tweet.quote && (
        <div
          style={{
            marginTop: '.2em',
            paddingInlineStart: '.7em',
            borderInlineStart: '3px solid var(--bp-surface-divider-color)',
          }}
        >
          {tweet.quote.author ? (
            <div style={vGap}>
              <InlineUser
                id={tweet.quote.author.id}
                name={tweet.quote.author.name}
                avatarUrl={tweet.quote.author.avatar_url}
                tweet={tweet.quote}
              />
              <div style={{ whiteSpace: 'pre-wrap' }}>
                <Tweet text={tweet.quote.text} />
              </div>
              <MediaAndQuote tweet={tweet.quote} />
            </div>
          ) : (
            <Callout text={tweet.quote.text} />
          )}
        </div>
      )}
      {media.map(([user, media]) => (
        <div
          key={user.screen_name}
          style={{
            ...vGap,
            marginTop: '.3em',
            paddingInlineStart: '.7em',
            borderInlineStart: '3px solid var(--bp-surface-divider-color)',
          }}
        >
          <InlineUser id={user.screen_name} name={user.name} avatarUrl={user.avatar_url} />
          <Media media={media} />
        </div>
      ))}
    </>
  )
}

const mediaStyle = { minWidth: 0, maxWidth: '100%', maxHeight: '70vh' } satisfies CSSProperties

function Media({ media }: { media: XMedia[] }) {
  return (
    <div style={{ display: 'flex', maxWidth: '100%', gap: 4 }}>
      {media.map(m =>
        m.type === 'photo' ? (
          <img
            key={m.url}
            src={m.url}
            alt=""
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
            style={mediaStyle}
          />
        ) : m.type === 'video' || m.type === 'gif' ? (
          <video
            key={m.url}
            src={m.url}
            poster={m.thumbnail_url}
            style={mediaStyle}
            preload="none"
            controls
          />
        ) : (
          <Callout key={m.url} text={`Unsupported media type: ${m.type}`} />
        ),
      )}
    </div>
  )
}
