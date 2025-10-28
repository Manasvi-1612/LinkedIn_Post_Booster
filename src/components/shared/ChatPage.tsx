"use client"

import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"

interface Message {
    id: number
    role: "user" | "assistant"
    content: string
}

const ChatPage = () => {
    const [messages, setMessages] = useState<Message[]>([])
    const [input, setInput] = useState("")
    const [chats, setChats] = useState<{ id: number; title: string }[]>([])
    const [activeChat, setActiveChat] = useState<number | null>(null)

    const handleSend = async () => {
        if (!input.trim()) return

        const newMessage: Message = {
            id: Date.now(),
            role: "user",
            content: input,
        }

        const updatedMessages = [...messages, newMessage]
        setMessages(updatedMessages)
        setInput("")

        const res = await fetch("/api/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: updatedMessages })
        })

        const data = await res.json()

        console.log("data", data)

        const assistantMessage: Message = {
            id: Date.now() + 1,
            role: "assistant",
            content: data.message.content,
        }

        setMessages(prev => [...prev, assistantMessage])
    }

    const handleNewChat = () => {
        const newChatId = Date.now()
        setChats((prev) => [...prev, { id: newChatId, title: "New Chat" }])
        setActiveChat(newChatId)
        setMessages([])
    }

    return (
        <div className="flex h-screen bg-background text-foreground overflow-hidden">
            <div className="w-64 border-r flex flex-col">
                <div className="p-4 border-b">
                    <Button onClick={handleNewChat} className="w-full">
                        + New Chat
                    </Button>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                    <div className="space-y-2">
                        {chats.map((chat) => (
                            <Button
                                key={chat.id}
                                variant={activeChat === chat.id ? "secondary" : "ghost"}
                                className="w-full justify-start text-left"
                                onClick={() => setActiveChat(chat.id)}
                            >
                                {chat.title}
                            </Button>
                        ))}
                    </div>
                </div>
            </div>

            <div className="flex-1 flex flex-col">
                <div className="flex-1 overflow-y-auto p-6">
                    <div className="space-y-4">
                        {messages.map((msg) => (
                            <Card
                                key={msg.id}
                                className={cn(
                                    "max-w-[80%] p-3",
                                    msg.role === "user"
                                        ? "ml-auto bg-primary text-primary-foreground"
                                        : "mr-auto"
                                )}
                            >
                                <CardContent className="p-0 whitespace-pre-line">{msg.content}</CardContent>
                            </Card>
                        ))}
                    </div>
                </div>

                <Separator />

                <div className="p-4 border-t flex items-center gap-2">
                    <Textarea
                        placeholder="Send a message..."
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        className="resize-none"
                        rows={2}
                    />
                    <Button onClick={handleSend} disabled={!input.trim()}>
                        Send
                    </Button>
                </div>
            </div>
        </div>
    )
}

export default ChatPage
