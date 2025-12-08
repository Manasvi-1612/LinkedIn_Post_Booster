"use client";

import React, { useEffect, useState } from "react";
import {
    InputGroup,
    InputGroupAddon,
    InputGroupButton,
    InputGroupTextarea,
} from "@/components/ui/input-group";
import { ArrowUpIcon, Copy, PlusIcon, RefreshCw, SquarePen, WandSparkles } from "lucide-react";
import { Badge } from "../ui/badge";
import { useRouter } from "next/navigation";
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Spinner } from "../ui/spinner";
import { Card, CardContent } from "../ui/card";
import { cn } from "@/lib/utils";
import { Skeleton } from "../ui/skeleton";
import { toast } from "sonner"

interface Message {
    role: "user" | "assistant";
    content: string;
}

interface Chat {
    id: string;
    title: string;
}

export const ChatSection = ({
    mode,
    initchats,
}: {
    mode: string;
    initchats: Chat[];
}) => {
    const [input, setInput] = useState("");
    const [showDialog, setShowDialog] = useState(false);
    const [messages, setMessages] = useState<Message[]>([]);
    const [activeChat, setActiveChat] = useState<string | null>(null);
    const [chats, setChats] = useState(initchats);

    const [url, setUrl] = useState<string>("");
    const [isLoading, setIsLoading] = useState(false);

    const router = useRouter();

    useEffect(() => {
        if (!activeChat || mode === "guest") return;
        const fetchMessages = async () => {
            setIsLoading(true);
            try {
                const res = await fetch(`/api/conversations/${activeChat}`);
                if (!res.ok) throw new Error("Failed to load conversation");
                const data = await res.json();
                setMessages(data.messages || []);
            } catch (err) {
                console.error(err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchMessages();
    }, [activeChat, mode]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isLoading) return;
        setIsLoading(true);

        try {
            const res = await fetch("/api/onboarding", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url }),
            });

            if (res.ok) {
            } else {
                const errorData = await res.json();
                console.log("Error:", errorData);
            }
        } catch (error) {
            console.error("Request failed:", error);
        } finally {
            setIsLoading(false);
            setShowDialog(!showDialog);
            router.push("/");
        }
    };

    const handleSend = async () => {
        if (!input.trim()) return

        const newMessage: Message = { role: "user", content: input }
        const updatedMessages = [...messages, newMessage]
        setMessages(updatedMessages)
        setInput("")
        setIsLoading(true)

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

            if (mode !== "guest") {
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

        } finally {
            setIsLoading(false)
        }
    }

    const handleNewChat = () => {
        setActiveChat(null);
        setMessages([]);
        setInput("");
    };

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
        setIsLoading(true)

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
            setIsLoading(false)
        }
    }

    console.log("messages:", mode);

    return (
        <div className={cn(`${mode === "user" ? '' : 'flex-col'} flex h-screen bg-background text-foreground overflow-hidden`)}>
            {mode === "user" ? (
                <div className="w-64 border-r flex flex-col">
                    <div className="p-4 border-b space-y-4">
                        <Button
                            variant={"link"}
                            className="text-[16px] cursor-pointer justify-start text-left"
                        >
                            <svg
                                xmlns="http://www.w3.org/2000/svg"
                                width="20"
                                height="20"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                className="lucide lucide-linkedin-icon lucide-linkedin"
                            >
                                <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                                <rect width="4" height="12" x="2" y="9" />
                                <circle cx="4" cy="4" r="2" />
                            </svg>
                            Post Booster
                        </Button>
                        <Button
                            variant={"outline"}
                            onClick={handleNewChat}
                            className="w-full justify-start text-left"
                        >
                            <SquarePen />
                            New Chat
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
            ) : <div className="p-4">
                <Button
                    variant={"link"}
                    className="text-[16px] cursor-pointer justify-start text-left"
                >
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="lucide lucide-linkedin-icon lucide-linkedin"
                    >
                        <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
                        <rect width="4" height="12" x="2" y="9" />
                        <circle cx="4" cy="4" r="2" />
                    </svg>
                    Post Booster
                </Button>
            </div>}


            {mode === "unknown" ?
                <div className="flex flex-col w-full items-center justify-center gap-6 h-full">
                    <InputGroup className="w-full max-w-4xl rounded-3xl p-2">
                        <InputGroupTextarea
                            className="resize-none"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey && input.trim()) {
                                    e.preventDefault();
                                    setShowDialog(!showDialog);
                                }
                            }}
                            placeholder="What do you want to post..."
                        />

                        <InputGroupAddon align="block-end">
                            <InputGroupButton variant="outline" className="rounded-full" size="icon-xs">
                                <PlusIcon />
                            </InputGroupButton>

                            <AlertDialog open={showDialog} onOpenChange={setShowDialog}>
                                <AlertDialogTrigger asChild>
                                    <InputGroupButton
                                        variant="default"
                                        className="rounded-full ml-auto"
                                        size="icon-xs"
                                        disabled={!input.trim()}
                                    >
                                        <ArrowUpIcon />
                                        <span className="sr-only">Send</span>
                                    </InputGroupButton>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>LinkedIn Profile</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            Drop your LinkedIn profile link to get started.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <form onSubmit={handleSubmit}>
                                        <Input
                                            id="url"
                                            type="url"
                                            placeholder="https://www.linkedin.com/in/your-profile"
                                            value={url}
                                            onChange={(e) => setUrl(e.target.value)}
                                            required
                                        />

                                        <div className="flex justify-between gap-2 mt-4">
                                            <div className="space-x-2">
                                                <Button type="submit" disabled={isLoading}>
                                                    Continue
                                                </Button>

                                                <Button
                                                    variant="outline"
                                                    type="button"
                                                    onClick={() => {
                                                        document.cookie = "skip_user=true; path=/; max-age=86400";
                                                        router.push("/");
                                                    }}
                                                >
                                                    Skip for now
                                                </Button>
                                            </div>

                                            {isLoading && (
                                                <Button disabled variant="ghost" size="sm">
                                                    <Spinner /> Loading your profile...
                                                </Button>
                                            )}
                                        </div>
                                    </form>
                                </AlertDialogContent>
                            </AlertDialog>
                        </InputGroupAddon>
                    </InputGroup>
                    <div className="flex gap-2">
                        <Badge variant="outline" className="rounded-full">
                            <WandSparkles /> Outline
                        </Badge>
                        <Badge variant="outline" className="rounded-full">
                            <WandSparkles /> Outline
                        </Badge>
                    </div>
                </div> :

                <div className="flex flex-col h-full w-full min-h-0">
                    <div className="flex-grow p-4 overflow-y-auto space-y-4">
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
                                {msg.role === "assistant" && (<div className="flex items-center gap-2 ml-2 mt-1"> <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => handleRetry(i)} > <RefreshCw className="h-3.5 w-3.5 mr-1" /> Retry </Button> <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => handleCopy(msg.content)} > <Copy className="h-3.5 w-3.5 mr-1" /> Copy </Button> </div>)}
                            </div>
                        ))}
                        {isLoading && (
                            <div className="max-w-[80%] mr-auto p-3 animate-pulse space-y-2">
                                <Skeleton className="h-4 w-[350px]" />
                                <Skeleton className="h-4 w-[250px]" />
                                <Skeleton className="h-4 w-[200px]" />
                            </div>
                        )}
                    </div>

                    <div className="p-4 space-y-4 lex-shrink-0 flex flex-col items-center shadow-[0_-4px_6px_-2px_rgba(0,0,0,0.15)]">
                        <InputGroup className="w-full max-w-4xl rounded-3xl p-2">
                            <InputGroupTextarea
                                className="resize-none"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey && input.trim()) {
                                        e.preventDefault()
                                        handleSend()
                                    }
                                }}
                                placeholder={messages && messages.length > 0 ? "Ask a follow up question..." : "What is the content you want to create a Linkedin post for? Describe the context, tone and content language for better results."}
                            />

                            <InputGroupAddon align="block-end">
                                <InputGroupButton variant="outline" className="rounded-full" size="icon-xs">
                                    <PlusIcon />
                                </InputGroupButton>

                                <InputGroupButton
                                    variant="default"
                                    className="rounded-full ml-auto"
                                    size="icon-xs"
                                    disabled={!input.trim()}
                                    onClick={handleSend}
                                >
                                    <ArrowUpIcon />
                                    <span className="sr-only">Send</span>
                                </InputGroupButton>
                            </InputGroupAddon>
                        </InputGroup>
                        <div className="flex gap-2">
                            <Badge variant="outline" className="rounded-full">
                                <WandSparkles /> Outline
                            </Badge>
                            <Badge variant="outline" className="rounded-full">
                                <WandSparkles /> Outline
                            </Badge>
                        </div>
                    </div>
                </div>
            }
        </div>
    );
};
