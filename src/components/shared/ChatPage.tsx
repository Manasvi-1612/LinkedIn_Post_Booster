"use client"

import React, { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { Copy, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { Skeleton } from "@/components/ui/skeleton"
import { useRouter } from "next/navigation";
import { clearCookies } from "@/lib/actions"

interface Message {
    role: "user" | "assistant"
    content: string
}

interface Chat {
    id: string
    title: string
}

const ChatPage = ({ isGuest, initchats }: { isGuest: boolean, initchats: Chat[] }) => {
    const [messages, setMessages] = useState<Message[]>([])
    const [input, setInput] = useState("")
    const [activeChat, setActiveChat] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [chats, setChats] = useState(initchats)


    const router = useRouter()


    useEffect(() => {
        if (!activeChat || isGuest) return
        const fetchMessages = async () => {
            setLoading(true)
            try {
                const res = await fetch(`/api/conversations/${activeChat}`)
                if (!res.ok) throw new Error("Failed to load conversation")
                const data = await res.json()
                setMessages(data.messages || [])
            } catch (err) {
                console.error(err)
                toast.error("Failed to load chat messages.")
            } finally {
                setLoading(false)
            }
        }
        fetchMessages()
    }, [activeChat, isGuest])

    const handleSend = async () => {
        if (!input.trim()) return

        const newMessage: Message = { role: "user", content: input }
        const updatedMessages = [...messages, newMessage]
        setMessages(updatedMessages)
        setInput("")
        setLoading(true)

        try {
            const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    messages: updatedMessages,
                    chatId: activeChat,
                }),
            })

            const data = await res.json()
            if (!res.ok) throw new Error(data.error || "Failed to generate response")

            if (!isGuest) {
                if (!activeChat && data.chatId) {
                    setActiveChat(data.chatId)
                    setChats((prev) => [
                        { id: data.chatId, title: data.title || "New Chat" },
                        ...prev,
                    ])
                } else if (data.title) {
                    setChats((prev) =>
                        prev.map((c) =>
                            c.id === activeChat ? { ...c, title: data.title } : c
                        )
                    )
                }
            }

            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: data.message.content },
            ])
        } catch (err) {
            console.error(err)
            toast.error("Failed to get response from AI.")
        } finally {
            setLoading(false)
        }
    }

    const handleNewChat = () => {
        setActiveChat(null)
        setMessages([])
        setInput("")
        toast.success("New chat started!")
    }

    const handleCopy = async (text: string) => {
        await navigator.clipboard.writeText(text)
        toast.success("Copied to clipboard!")
    }

    const handleRetry = async (index: number) => {
        const target = messages[index - 1]
        if (!target || target.role !== "user") {
            toast.error("No user message found for retry.")
            return
        }

        const updatedMessages = messages.slice(0, index)
        setMessages(updatedMessages)
        setLoading(true)

        try {
            const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messages: updatedMessages, chatId: activeChat }),
            })
            const data = await res.json()
            setMessages((prev) => [
                ...prev,
                { role: "assistant", content: data.message.content },
            ])
        } catch {
            toast.error("Retry failed.")
        } finally {
            setLoading(false)
        }
    }

    const handleAddProfile = async () => {
        try {
            await clearCookies()
            router.push("/onboarding");
        } catch (error) {
            console.error("Failed to clear cookies:", error);
        }
    }

    return (
        <div className="flex h-screen bg-background text-foreground overflow-hidden">

            {!isGuest && (
                <div className="w-64 border-r flex flex-col">
                    <div className="p-4 border-b">
                        <Button onClick={handleNewChat} className="w-full">
                            + New Chat
                        </Button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                        {chats.map((chat) => (
                            <Button
                                key={chat.id}
                                variant={activeChat === chat.id ? "secondary" : "ghost"}
                                className="w-full justify-start text-left truncate"
                                onClick={() => setActiveChat(chat.id)}
                                title={chat.title}
                            >
                                {chat.title.length > 30
                                    ? `${chat.title.slice(0, 30)}...`
                                    : chat.title}
                            </Button>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex-1 flex flex-col">
                {isGuest && <div className="flex justify-end p-4">
                    <Button variant={"outline"} className="rounded-full" onClick={handleAddProfile}>
                        Add profile
                    </Button>
                </div>}
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                    {messages.map((msg, i) => (
                        <div key={i} className="flex flex-col gap-1">
                            <Card
                                className={cn(
                                    "max-w-[80%] p-3",
                                    msg.role === "user"
                                        ? "ml-auto bg-primary text-primary-foreground"
                                        : "mr-auto"
                                )}
                            >
                                <CardContent className="p-0 whitespace-pre-line">
                                    {msg.content}
                                </CardContent>
                            </Card>

                            {msg.role === "assistant" && (
                                <div className="flex items-center gap-2 ml-2 mt-1">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        onClick={() => handleRetry(i)}
                                    >
                                        <RefreshCw className="h-3.5 w-3.5 mr-1" />
                                        Retry
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        onClick={() => handleCopy(msg.content)}
                                    >
                                        <Copy className="h-3.5 w-3.5 mr-1" />
                                        Copy
                                    </Button>
                                </div>
                            )}
                        </div>
                    ))}

                    {loading && (
                        <Card className="max-w-[80%] mr-auto p-3 animate-pulse">
                            <CardContent className="p-0 space-y-2">
                                <Skeleton className="h-4 w-[250px]" />
                                <Skeleton className="h-4 w-[200px]" />
                                <Skeleton className="h-4 w-[180px]" />
                            </CardContent>
                        </Card>
                    )}
                </div>

                <Separator />

                <div className="p-4 border-t flex items-center gap-2">
                    <Textarea
                        placeholder="Tell me about your post..."
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault()
                                handleSend()
                            }
                        }}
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
