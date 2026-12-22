import {
  AnchorButton,
  Button,
  ButtonVariant,
  Classes,
  Code,
  Dialog,
  DialogBody,
  DialogFooter,
  Divider,
  FormGroup,
  HTMLSelect,
  InputGroup,
  Intent,
  Section,
  SectionCard,
  TextArea,
} from '@blueprintjs/core'
import { ExternalLink } from 'lucide-react'
import {
  type CSSProperties,
  type Dispatch,
  type HTMLAttributes,
  type JSX,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from 'react'

import { useMyContext } from './Context.tsx'
import HttpRequestParams from './HttpRequestParams.tsx'
import type { FeedType } from './types.ts'
import { iconSize, param, parseFeedLink } from './utils.ts'

type Param = {
  value: string
  setValue: Dispatch<SetStateAction<string>>
  key: string
  desc?: string | JSX.Element
  placeholder?: string
  script?: boolean
  extra?: JSX.Element
  hide?: true
}

export default function FeedEditor({
  title,
  defaultFeedLink,
  isOpen,
  close,
  showFolderSelector,
  callback,
}: {
  title: string
  defaultFeedLink: string
  isOpen: boolean
  close: () => void
  showFolderSelector?: true
  callback: (feedLink: string, folderId: number | null) => Promise<void>
}) {
  const { foldersWithFeeds, selected, feedsById } = useMyContext()
  const [loading, setLoading] = useState(false)
  const [sectionOpen, setSectionOpen] = useState(true)
  const [scheme, url] = parseFeedLink(defaultFeedLink)
  const [feedType, setFeedType] = useState<FeedType>(scheme || 'feed')
  const dialogBodyRef = useRef<HTMLDivElement>(null)
  const selectedFolderRef = useRef<HTMLSelectElement>(null)
  const defaultFolderId =
    selected?.folder_id ??
    (selected?.feed_id != null ? feedsById?.get(selected.feed_id)?.folder_id : null)

  const [feedUrl, setFeedUrl] = useState(scheme ? '' : url)
  const feedParams: Param[] = [
    { value: feedUrl, setValue: setFeedUrl, key: '', placeholder: 'https://example.com/feed' },
  ]

  const [transHtmlUrl, setTransHtmlUrl] = useState('')
  const [transHtmlHeaders, setTransHtmlHeaders] = useState('')
  const [transHtmlTitle, setTransHtmlTitle] = useState('')
  const [transHtmlItems, setTransHtmlItems] = useState('')
  const [transHtmlItemTitle, setTransHtmlItemTitle] = useState('')
  const [transHtmlItemUrl, setTransHtmlItemUrl] = useState('')
  const [transHtmlItemUrlAttr, setTransHtmlItemUrlAttr] = useState('')
  const [transHtmlItemContent, setTransHtmlItemContent] = useState('')
  const [transHtmlItemDate, setTransHtmlItemDate] = useState('')
  const [transHtmlItemDateAttr, setTransHtmlItemDateAttr] = useState('')
  const transHtmlParams: Param[] = [
    {
      value: transHtmlUrl,
      setValue: setTransHtmlUrl,
      key: 'url',
      placeholder: 'https://example.com',
      extra: (
        <HttpRequestParams
          url={transHtmlUrl}
          setUrl={setTransHtmlUrl}
          headers={transHtmlHeaders}
          setHeaders={setTransHtmlHeaders}
        />
      ),
    },
    { value: transHtmlHeaders, setValue: setTransHtmlHeaders, key: 'headers', hide: true },
    {
      value: transHtmlTitle,
      setValue: setTransHtmlTitle,
      key: 'title',
      desc: 'CSS selector targetting title of RSS',
      placeholder: 'title',
    },
    {
      value: transHtmlItems,
      setValue: setTransHtmlItems,
      key: 'items',
      desc: 'CSS selector targetting items',
      placeholder: 'html',
    },
    {
      value: transHtmlItemTitle,
      setValue: setTransHtmlItemTitle,
      key: 'item_title',
      desc: 'CSS selector targetting title of item',
      placeholder: 'same as item element',
    },
    {
      value: transHtmlItemUrl,
      setValue: setTransHtmlItemUrl,
      key: 'item_url',
      desc: 'CSS selector targetting URL of item',
      placeholder: 'same as item element',
    },
    {
      value: transHtmlItemUrlAttr,
      setValue: setTransHtmlItemUrlAttr,
      key: 'item_url_attr',
      desc: (
        <span>
          Attribute of <Code>item_url</Code> element as URL
        </span>
      ),
      placeholder: 'href',
    },
    {
      value: transHtmlItemContent,
      setValue: setTransHtmlItemContent,
      key: 'item_content',
      desc: 'CSS selector targetting content of item',
      placeholder: 'same as item element',
    },
    {
      value: transHtmlItemDate,
      setValue: setTransHtmlItemDate,
      key: 'item_date_published',
      desc: 'CSS selector targetting publication date of item',
      placeholder: 'same as item element',
    },
    {
      value: transHtmlItemDateAttr,
      setValue: setTransHtmlItemDateAttr,
      key: 'item_date_published_attr',
      desc: (
        <span>
          Attribute of <Code>item_date_published</Code> element as date
        </span>
      ),
      placeholder: 'element text',
    },
  ]

  const [transJsonUrl, setTransJsonUrl] = useState('')
  const [transJsonHomePageUrl, setTransJsonHomePageUrl] = useState('')
  const [transJsonTitle, setTransJsonTitle] = useState('')
  const [transJsonHeaders, setTransJsonHeaders] = useState('')
  const [transJsonItems, setTransJsonItems] = useState('')
  const [transJsonItemTitle, setTransJsonItemTitle] = useState('')
  const [transJsonItemUrl, setTransJsonItemUrl] = useState('')
  const [transJsonItemUrlPrefix, setTransJsonItemUrlPrefix] = useState('')
  const [transJsonItemContent, setTransJsonItemContent] = useState('')
  const [transJsonItemDate, setTransJsonItemDate] = useState('')
  const jsonPath = <A text="JSON path" href="https://github.com/tidwall/gjson" />
  const transJsonParams: Param[] = [
    {
      value: transJsonUrl,
      setValue: setTransJsonUrl,
      key: 'url',
      placeholder: 'https://example.com',
      extra: (
        <HttpRequestParams
          url={transJsonUrl}
          setUrl={setTransJsonUrl}
          headers={transJsonHeaders}
          setHeaders={setTransJsonHeaders}
        />
      ),
    },
    {
      value: transJsonHomePageUrl,
      setValue: setTransJsonHomePageUrl,
      key: 'home_page_url',
      desc: 'Home page URL of RSS',
    },
    {
      value: transJsonTitle,
      setValue: setTransJsonTitle,
      key: 'title',
      desc: <span>{jsonPath} to title of RSS</span>,
    },
    { value: transJsonHeaders, setValue: setTransJsonHeaders, key: 'headers', hide: true },
    {
      value: transJsonItems,
      setValue: setTransJsonItems,
      key: 'items',
      desc: <span>{jsonPath} to items</span>,
      placeholder: 'entire JSON response',
    },
    {
      value: transJsonItemTitle,
      setValue: setTransJsonItemTitle,
      key: 'item_title',
      desc: <span>{jsonPath} to title of item</span>,
    },
    {
      value: transJsonItemUrl,
      setValue: setTransJsonItemUrl,
      key: 'item_url',
      desc: <span>{jsonPath} to URL of item</span>,
    },
    {
      value: transJsonItemUrlPrefix,
      setValue: setTransJsonItemUrlPrefix,
      key: 'item_url_prefix',
      desc: 'Optional prefix for URL',
    },
    {
      value: transJsonItemContent,
      setValue: setTransJsonItemContent,
      key: 'item_content',
      desc: <span>{jsonPath} to content of item</span>,
    },
    {
      value: transJsonItemDate,
      setValue: setTransJsonItemDate,
      key: 'item_date_published',
      desc: <span>{jsonPath} to publication date of item</span>,
    },
  ]

  const [lua, setLua] = useState('')
  const luaParams: Param[] = [
    {
      value: lua,
      setValue: setLua,
      key: 'script',
      desc: (
        <span>
          Lua (docs: <A text="HTTP" href="https://github.com/cjoudrey/gluahttp" />,{' '}
          <A text="JSON" href="https://github.com/layeh/gopher-json" />)
        </span>
      ),
      script: true,
    },
  ]

  useEffect(() => {
    if (scheme)
      for (const { key, setValue } of {
        html: transHtmlParams,
        json: transJsonParams,
        lua: luaParams,
      }[scheme])
        setValue(url.searchParams.get(key) ?? '')
    // oxlint-disable-next-line react-hooks/exhaustive-deps react/exhaustive-effect-dependencies
  }, [scheme, url]) // `key` and `setValue` are immutable

  const onConfirm = async () => {
    if (showFolderSelector && !selectedFolderRef.current) return
    let feedLink = feedUrl
    if (feedType === 'feed') {
      if (!feedUrl) throw new Error('Feed link is required')
    } else {
      feedLink = `rsslab://${feedType}${stringify(
        { html: transHtmlParams, json: transJsonParams, lua: luaParams }[feedType],
      )}`
    }

    setLoading(true)
    // https://github.com/react/react/issues/34131
    void callback(
      feedLink,
      selectedFolderRef.current?.value ? +selectedFolderRef.current.value : null,
    )
      .then(() => {
        if (feedType === 'feed') setFeedUrl('')
        close()
      })
      .finally(() => setLoading(false))
  }

  const feedRef = useRef<HTMLDivElement>(null)
  const htmlRef = useRef<HTMLDivElement>(null)
  const jsonRef = useRef<HTMLDivElement>(null)
  const luaRef = useRef<HTMLDivElement>(null)
  const onSectionChange = () => {
    ;({ feed: feedRef, html: htmlRef, json: jsonRef, lua: luaRef })[feedType].current
      ?.querySelector<HTMLInputElement>(`.${Classes.INPUT}`)
      ?.focus()
    dialogBodyRef.current?.scrollTo(0, 0)
  }
  useEffect(onSectionChange, [feedType])

  return (
    <Dialog title={title} isOpen={isOpen} onClose={close} onOpened={onSectionChange}>
      <DialogBody ref={dialogBodyRef}>
        <FormGroup
          style={{ borderRadius: 'var(--bp-surface-border-radius)', boxShadow: 'var(--shadow)' }}
        >
          <FeedSection
            ref={feedRef}
            sectionStyle={{
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              boxShadow: 'none',
            }}
            formGroupStyle={{ marginBottom: 0 }}
            type="feed"
            title="Feed"
            params={feedParams}
            isOpen={sectionOpen}
            setIsOpen={setSectionOpen}
            curType={feedType}
            setCurType={setFeedType}
          />
          <Divider compact />
          <FeedSection
            ref={htmlRef}
            sectionStyle={{ borderRadius: 0, boxShadow: 'none' }}
            type="html"
            title="HTML Transformer"
            params={transHtmlParams}
            isOpen={sectionOpen}
            setIsOpen={setSectionOpen}
            curType={feedType}
            setCurType={setFeedType}
          />
          <Divider compact />
          <FeedSection
            ref={jsonRef}
            sectionStyle={{ borderRadius: 0, boxShadow: 'none' }}
            type="json"
            title="JSON Transformer"
            params={transJsonParams}
            isOpen={sectionOpen}
            setIsOpen={setSectionOpen}
            curType={feedType}
            setCurType={setFeedType}
          />
          <Divider compact />
          <FeedSection
            ref={luaRef}
            sectionStyle={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, boxShadow: 'none' }}
            type="lua"
            title="Lua"
            params={luaParams}
            isOpen={sectionOpen}
            setIsOpen={setSectionOpen}
            curType={feedType}
            setCurType={setFeedType}
          />
        </FormGroup>
        {showFolderSelector && (
          <FormGroup label="Folder">
            <HTMLSelect
              iconName="caret-down"
              options={[
                { value: '', label: '--' },
                ...(foldersWithFeeds ?? []).map(({ id, title }) => ({ value: id, label: title })),
              ]}
              defaultValue={defaultFolderId == null ? undefined : defaultFolderId}
              ref={selectedFolderRef}
              fill
            />
          </FormGroup>
        )}
      </DialogBody>
      <DialogFooter
        actions={
          <Button
            text="Save"
            loading={loading}
            intent={Intent.PRIMARY}
            onClick={onConfirm}
            disabled={!sectionOpen}
            fill
          />
        }
      />
    </Dialog>
  )
}

function FeedSection({
  ref,
  sectionStyle,
  formGroupStyle,
  type,
  title,
  params,
  isOpen,
  setIsOpen,
  curType,
  setCurType,
}: {
  ref: RefObject<HTMLDivElement | null>
  sectionStyle: CSSProperties
  formGroupStyle?: CSSProperties
  type: FeedType
  title: string
  params: Param[]
  isOpen: boolean
  setIsOpen: Dispatch<SetStateAction<boolean>>
  curType: FeedType
  setCurType: Dispatch<SetStateAction<FeedType>>
}) {
  return (
    <Section
      style={sectionStyle}
      title={title}
      titleRenderer={Span}
      ref={ref}
      collapseProps={{
        isOpen: isOpen && curType === type,
        onToggle: () => {
          if (isOpen && curType === type) {
            setIsOpen(false)
          } else {
            setCurType(type)
            setIsOpen(true)
          }
        },
        keepChildrenMounted: true,
        transitionDuration: 0,
      }}
      collapsible
      compact
    >
      <SectionCard>
        {params.map(({ value, setValue, key, desc, placeholder, script, extra, hide }) => (
          <FormGroup
            key={key}
            label={key && <Code>{key}</Code>}
            labelInfo={<small>{desc}</small>}
            style={{ ...formGroupStyle, display: hide && 'none' }}
          >
            {script ? (
              <TextArea
                fill
                spellCheck="false"
                size="small"
                wrap="off"
                value={value}
                style={{ minHeight: '20em', fontFamily: 'var(--monospace)' }}
                onChange={evt => setValue(evt.target.value)}
              />
            ) : (
              <div
                style={{
                  borderRadius: 'var(--bp-surface-border-radius)',
                  boxShadow: extra && 'var(--shadow)',
                }}
              >
                <InputGroup
                  value={value}
                  placeholder={placeholder}
                  spellCheck="false"
                  style={{
                    boxShadow: extra && 'none',
                    borderBottomLeftRadius: extra && 0,
                    borderBottomRightRadius: extra && 0,
                  }}
                  onValueChange={setValue}
                />
                {extra && <Divider compact />}
                {extra}
              </div>
            )}
          </FormGroup>
        ))}
        {type !== 'feed' && (
          <AnchorButton
            text="Preview"
            href={`api/transform/${type}${stringify(params)}`}
            target="_blank"
            intent={Intent.PRIMARY}
            endIcon={<ExternalLink size={iconSize} />}
            variant={ButtonVariant.OUTLINED}
            fill
          />
        )}
      </SectionCard>
    </Section>
  )
}

function Span(props: HTMLAttributes<HTMLSpanElement>) {
  return <span {...props} />
}

function A({ text, href }: { text: string; href: string }) {
  return (
    <a
      style={{ color: 'inherit', textDecoration: 'underline' }}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="no-referrer"
    >
      {text}
    </a>
  )
}

function stringify(params: Param[]) {
  return param(
    Object.fromEntries(params.filter(({ value }) => value).map(({ key, value }) => [key, value])),
  )
}
