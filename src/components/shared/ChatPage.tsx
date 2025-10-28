"use client"

import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";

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

    const handleCopy = async (text: string) => {
        await navigator.clipboard.writeText(text);
        toast.success("Copied to clipboard!");
    };

    const handleRetry = async (index: number) => {
        const targetMessage = messages[index - 1]; // user message before assistant

        if (!targetMessage || targetMessage.role !== "user") {
            toast.error("No user message found for retry.");
            return;
        }

        const updatedMessages = messages.slice(0, index); // everything before this assistant
        setMessages(updatedMessages);

        const res = await fetch("/api/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                messages: updatedMessages,
                model: "gemini-2.5-flash", // use fallback model
            }),
        });

        const data = await res.json();

        const newAssistantMessage: Message = {
            id: Date.now(),
            role: "assistant",
            content: data.message.content,
        };

        setMessages((prev) => [...prev, newAssistantMessage]);
    };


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
                        {messages.map((msg, index) => (
                            <div key={msg.id} className="flex flex-col gap-1">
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
                                            onClick={() => handleRetry(index)}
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


                    </div>
                </div>

                <Separator />

                <div className="p-4 border-t flex items-center gap-2">
                    <Textarea
                        placeholder="Send a message..."
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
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
