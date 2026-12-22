import { iconSize } from './utils.ts'

export default function CustomFeedIcon({ src }: { src: string }) {
  return (
    <img
      style={{ marginRight: 8, width: iconSize, aspectRatio: '1/1' }}
      alt="feed icon"
      src={src}
    />
  )
}
