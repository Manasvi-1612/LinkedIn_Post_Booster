"use client"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Check, Copy, Download, Timer, ToyBrick } from "lucide-react"
import { useState, useEffect } from "react"

export type Post = {
  angle?: string
  content: string
  finalCta?: string
  metadata?: {
    generationTime?: number
    tokens?: number
  }
}

type HookGroup = {
  title: string
  options: string[]
}

function normalizeForLinkedIn(text: string) {
  if (!text) return ""
  return (
    text
      // strip common markdown emphasis/code markers
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/__(.*?)__/g, "$1")
      .replace(/\*(.*?)\*/g, "$1")
      .replace(/_(.*?)_/g, "$1")
      .replace(/`{1,3}([\s\S]*?)`{1,3}/g, "$1")
      // normalize list bullets to dash
      .replace(/^\s*[-*]\s+/gm, "- ")
      // tidy whitespace
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  )
}

function sanitizeHashtag(tag: string) {
  const core = (tag || "").trim().replace(/^#/, "").replace(/\s+/g, "")
  if (!core) return ""
  return `#${core.toLowerCase()}`
}

export function PostCard({ post, index }: { post: Post; index: number }) {
  const [copiedBody, setCopiedBody] = useState(false)
  const [copiedAll, setCopiedAll] = useState(false)


  const buildLinkedInText = () => {
    const body = normalizeForLinkedIn(post.content || "")
    const cta = normalizeForLinkedIn(post.finalCta || "")
    
    const parts: string[] = []
    if (body) parts.push("", body)
    if (cta) parts.push("", cta)

    return parts.join("\n")
  }

  const buildContentAndTags = () => {
    const body = normalizeForLinkedIn(post.content || "")
    const parts: string[] = []
    if (body) parts.push(body)
    // if (cleanedTags) parts.push("", cleanedTags)
    return parts.join("\n")
  }

  const saveText = () => {
    const blob = new Blob([buildLinkedInText()], { type: "text/plain;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `post-${index}.txt`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const copy = async (text: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(text)
    setter(true)
    setTimeout(() => setter(false), 1200)
  }

  console.log("Rendering PostCard with post:", post);

  return (
    <Card className="border-border/70 bg-transparent w-full max-w-none flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-start text-xs text-muted-foreground">
          <span>Post {index}</span>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-4 flex-grow flex flex-col">

        <div className="flex-grow flex flex-col rounded-md border border-border/60 bg-secondary/30 p-4 space-y-3">
          <p className="whitespace-pre-wrap text-sm text-muted-foreground flex-grow leading-relaxed">{post.content}</p>
        </div>

        <div className="space-y-3">
          {post.finalCta && (
            <div className="text-sm italic text-muted-foreground border-l-2 border-primary/30 pl-3 py-1.5">
              {post.finalCta}
            </div>
          )}

        </div>



        <div className="flex flex-wrap items-center gap-2 justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => copy(buildContentAndTags(), setCopiedBody)}
            className="text-xs h-7 px-2"
            aria-label="Copy content and tags"
            title="Copy content and tags"
          >
            {copiedBody ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
            Content + Tags
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => copy(buildLinkedInText(), setCopiedAll)}
            className="text-xs h-7 px-2"
            aria-label="Copy all (Title + Hook + Content + Tags)"
            title="Copy all (Title + Hook + Content + Tags)"
          >
            {copiedAll ? <Check className="h-4 w-4 mr-1" /> : <Copy className="h-4 w-4 mr-1" />}
            Copy All
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={saveText}
            className="text-xs h-7 px-2"
            aria-label="Save as text file"
            title="Save as text file"
          >
            <Download className="h-4 w-4 mr-1" />
            Save
          </Button>
        </div>

        {/* Metadata */}
        {post.metadata && (
          <div className="flex items-center justify-end gap-4 pt-3 border-t border-border/60">
            {post.metadata.generationTime && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Generation Time">
                <Timer className="h-3.5 w-3.5" />
                <span>{(post.metadata.generationTime / 1000).toFixed(2)}s</span>
              </div>
            )}
            {post.metadata.tokens && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground" title="Estimated Tokens">
                <ToyBrick className="h-3.5 w-3.5" />
                <span>{post.metadata.tokens}</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}