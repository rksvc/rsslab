export type FeedState = { unread: number; starred: number; last_refreshed?: string; error?: string }

export type Status = {
  running: number
  last_refreshed: string | null
  state: Map<number | string, FeedState>
}

export type Folder = { id: number; title: string; is_expanded: boolean }

export type Feed = {
  id: number
  folder_id: number | null
  title: string
  link?: string
  feed_link: string
  has_icon: boolean | null
}

export type XUser = { id: string; name: string; avatar_url: string }

export type XPublisher = { avatar_url: string; name: string; screen_name: string }

export type XMedia = { url: string; thumbnail_url: string; type: string; publisher?: XPublisher }

export type XStatus = {
  id: string
  author?: XUser
  text: string
  replies: number
  reposts: number
  likes: number
  views: number
  created_at: string
  media?: XMedia[]
  quote?: XStatus
}

export type FolderWithFeeds = Folder & { feeds: Feed[] }

export type Item = {
  id: number
  guid: string
  feed_id: number
  title: string
  link: string
  date: string
  status: 'unread' | 'read' | 'starred'
  image?: string
  podcast_url?: string
}

export type ItemWithContent = Item & { content: string }

export type Items = { list: Item[]; has_more: boolean }

export enum Theme {
  Auto,
  Light,
  Dark,
}

export type Settings = { refresh_rate?: number; theme: Theme }

export type Filter = 'Unread' | 'Feeds' | 'Starred' | 'X'

// https://stackoverflow.com/a/53229567
type Without<T, U> = { [P in Exclude<keyof T, keyof U>]?: undefined }
type Xor<T, U> = T | U extends object ? (Without<T, U> & U) | (Without<U, T> & T) : T | U

export type Selected =
  | Xor<{ x_id: string }, Xor<{ feed_id: number }, { folder_id: number }>>
  | null // all
  | undefined // none

export type Transformer = 'html' | 'json' | 'lua'
export type FeedType = 'feed' | Transformer
