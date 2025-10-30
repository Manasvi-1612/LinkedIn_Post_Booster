import React from 'react'

import ChatPage from "@/components/shared/ChatPage"
import { getChats, getUserMode } from '@/lib/actions'


export default async function Page() {
  const mode = await getUserMode()

  const isGuest = mode === "guest"

  const chats = await getChats()

  return (
    <>
      <ChatPage isGuest={isGuest} initchats={chats} />
    </>
  )
}
