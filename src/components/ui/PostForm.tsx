"use client"

import type React from "react"

import { useEffect, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Plus } from "lucide-react"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group"



type SelectWithCustomProps = {
  name: string
  label: string
  placeholder: string
  options: string[]
  disabled?: boolean
}

function SelectWithCustom({ name, label, placeholder, options, disabled }: SelectWithCustomProps) {
  const [value, setValue] = useState<string>("")
  const [mode, setMode] = useState<"preset" | "custom">("preset")
  const [custom, setCustom] = useState<string>("")
  const customInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (mode === "custom") {
      customInputRef.current?.focus()
    }
  }, [mode])

  const display = mode === "custom" ? custom : value

  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              disabled={disabled}
              className="justify-between w-full bg-transparent"
              aria-label={`Select ${label}`}
              title={`Select ${label}`}
            >
              <span className={display ? "text-foreground" : "text-muted-foreground"}>{display || placeholder}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
            {options.map((opt) => (
              <DropdownMenuItem
                key={opt}
                onClick={() => {
                  setMode("preset")
                  setValue(opt)
                }}
              >
                {opt}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              onClick={() => {
                setMode("custom")
                setValue("")
              }}
            >
              Custom…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {mode === "custom" && (
        <Input
          ref={customInputRef}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder={`Enter custom ${label.toLowerCase()}`}
          disabled={disabled}
          aria-label={`Custom ${label}`}
        />
      )}

      {/* Hidden input to submit final value */}
      <input type="hidden" name={name} value={(mode === "custom" ? custom : value) || ""} />
    </div>
  )
}

export function PostForm({
  onSubmit,
  isLoading,
  submitButton,
}: {
  onSubmit: (formData: FormData) => void
  isLoading: boolean
  submitButton: React.ReactNode
}) {
  const formRef = useRef<HTMLFormElement>(null)

  const [linkedinUrl, setLinkedinUrl] = useState("");

  return (
    <form
      ref={formRef}
      onChange={() => {
        console.log(formRef.current?.elements);
      }}
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        fd.set("linkedinUrl", linkedinUrl);
        onSubmit(fd)
      }}
      className="grid gap-4"
    >
      <div className="flex items-center justify-between">
        <RadioGroup defaultValue="individual" className="flex gap-4">
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="individual" id="individual" className="cursor-pointer" />
            <Label htmlFor="individual" className="cursor-pointer" >Individual</Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="company" id="company" className="cursor-pointer" />
            <Label htmlFor="company" className="cursor-pointer" >Company Specific</Label>
          </div>
        </RadioGroup>

        <Dialog>
          <DialogTrigger className="p-3 rounded-full bg-accent/90 transition-colors">
            <Plus className="size-4" />
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Customize AI</DialogTitle>
              <DialogDescription>
                You can now import your style or that of your preferred creator by providing the LinkedIn profile URL 👇
                <br />
                Your URL should look like this ⤵
              </DialogDescription>
              <Input
                id="linkedinUrl"
                name="linkedinUrl"
                value={linkedinUrl}
                onChange={(e) => {
                  setLinkedinUrl(e.target.value);
                  console.log(e.target.value);
                }}
                placeholder="e.g. https://www.linkedin.com/in/johndoe/"
                type="url"
                disabled={isLoading}
                className="mt-2 cursor-pointer"
              />
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Apply
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="topic">What do you want to post</Label>
        <Input
          id="topic"
          name="topic"
          placeholder="e.g. Myths while hiring a Sales Professional"
          required
          disabled={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SelectWithCustom
          name="audience"
          label="Target Audience"
          placeholder="Select or add custom"
          options={["Founders in SaaS", "Product managers", "Software engineers", "Designers", "Marketers"]}
          disabled={isLoading}
        />
        <SelectWithCustom
          name="tone"
          label="Post Type"
          placeholder="Select or add custom"
          options={["Practical, concise", "Conversational", "Contrarian", "Inspirational", "Data-driven"]}
          disabled={isLoading}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="styleUrl">LinkedIn Post Style Url(Optional)</Label>
          <Input
            id="styleUrl"
            name="styleUrl"
            placeholder="Import your style of your preferred creator by providing URL"
            disabled={isLoading}
            type="url"
          />
        </div>
        <SelectWithCustom
          name="background"
          label="What defines you the best"
          placeholder="Select or add custom"
          options={["Developer", "Marketer", "Recruiter", "Product Manager", "Content Creator"]}
          disabled={isLoading}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="cta">Call to action</Label>
        <Textarea
          id="cta"
          name="cta"
          placeholder="e.g. Ask readers about their process or share their best tip"
          rows={2}
          disabled={isLoading}
        />
      </div>

      <div className="flex items-center justify-end">{submitButton}</div>
    </form >
  )
}
