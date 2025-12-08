import React from 'react'
import { getChats, getUserMode } from '@/lib/actions'
import { ChatSection } from '@/components/shared/ChatSection'


export default async function Page() {
  const mode = await getUserMode()

  const chats = await getChats()

  return (
    <>
      {/* <ChatPage isGuest={isGuest} initchats={chats} /> */}

      <ChatSection mode={mode} initchats={chats} />
    </>
  )
}
