import React from 'react'

import ChatPage from "@/components/shared/ChatPage"
import { getChats, getUserMode } from '@/lib/actions'
import { ChatSection } from '@/components/shared/ChatSection'
import { Linkedin } from 'lucide-react'
import { Button } from '@/components/ui/button'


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
