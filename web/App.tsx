import {
  Card,
  Classes,
  Dialog,
  DialogBody,
  Divider,
  useBlueprintThemeTokens,
} from '@blueprintjs/core'
import { useEffect, useRef, useState } from 'react'

import { useMyContext } from './Context.tsx'
import FeedList from './FeedList.tsx'
import ItemList from './ItemList.tsx'
import ItemShow from './ItemShow.tsx'
import { cn } from './utils.ts'
import XTimeline from './XTimeline.tsx'

export default function App() {
  const tokens = useBlueprintThemeTokens()
  const caughtErrors = useRef(new Set<any>())
  const [errors, setErrors] = useState<string[]>([])
  useEffect(() => {
    window.addEventListener('unhandledrejection', evt => {
      if (!caughtErrors.current.has(evt.reason)) {
        caughtErrors.current.add(evt.reason)
        const message = evt.reason instanceof Error ? evt.reason.message : String(evt.reason)
        setErrors(errors => [...errors, message])
      }
    })
  }, [])

  const { filter, selected, selectedItemId } = useMyContext()
  return (
    <Card
      className={cn(
        Classes.THEME_ROOT,
        selected !== undefined && 'feed-selected',
        selectedItemId != null && 'item-selected',
      )}
      style={{
        ...tokens,
        fontSize: 15,
        padding: 0,
        height: '100vh',
        display: 'flex',
        boxShadow: 'none',
        borderRadius: 0,
      }}
    >
      <FeedList />
      <Divider id="list-divider" compact />
      {filter === 'X' ? (
        <XTimeline />
      ) : (
        <>
          <ItemList />
          <Divider id="item-divider" compact />
          <ItemShow />
        </>
      )}
      {errors.map((error, i) => (
        <Dialog
          title="Error"
          className="error"
          key={error}
          onClose={() => setErrors(errors => errors.toSpliced(i, 1))}
          isOpen
        >
          <DialogBody>{error}</DialogBody>
        </Dialog>
      ))}
    </Card>
  )
}
