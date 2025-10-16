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


  const [mode, setMode] = useState<"individual" | "company">("individual");

  return (
    <form
      ref={formRef}
      onChange={() => {
        console.log(formRef.current?.elements.namedItem("mode"));
      }}
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        onSubmit(fd)
      }}
      className="grid gap-4"
    >
      <div className="flex items-center justify-between">
        <RadioGroup
          name="mode"
          onValueChange={(value) => setMode(value as "individual" | "company")}
          defaultValue="individual"
          className="flex gap-4"
        >
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="individual" id="individual" className="cursor-pointer" />
            <Label htmlFor="individual" className="cursor-pointer" >Individual</Label>
          </div>
          <div className="flex items-center space-x-2">
            <RadioGroupItem value="company" id="company" className="cursor-pointer" />
            <Label htmlFor="company" className="cursor-pointer" >Company Specific</Label>
          </div>
        </RadioGroup>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="topic">Tell me about your post</Label>
        <Textarea
          id="topic"
          name="topic"
          placeholder="e.g. Networking strategies for remote teams"
          rows={1}
          required
          disabled={isLoading}
        />
      </div>

      {mode === "company" ?
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SelectWithCustom
            name="audience"
            label="Target Audience"
            placeholder="Select or add custom"
            options={[
              "Business Owners & Founders",
              "C-Level Executives (CEO, CTO, COO, CMO)",
              "Operations Managers & Directors",
              "Marketing & Sales Leaders",
              "Customer Service Heads",
              "Finance & Accounting Managers",
              "IT Managers & Technology Leads",
              "HR Managers",
            ]}
            disabled={isLoading}
          />
          <SelectWithCustom
            name="tone"
            label="Post Type"
            placeholder="Select or add custom"
            options={[
              "Healthcare Providers & Clinics",
              "Retail & E-commerce Businesses",
              "Manufacturing & Supply Chain",
              "Professional Services (Legal, Consulting, HR)",
              "Small and Medium-Sized Enterprises",
              "Regional Small Business Leaders",
            ]}
            disabled={isLoading}
          />
        </div>
        :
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
        </div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="linkedinUrl">LinkedIn Profile Url(Optional)</Label>
          <Input
            id="linkedinUrl"
            name="linkedinUrl"
            placeholder="Import your style of your preferred creator by providing URL"
            disabled={isLoading}
            type="url"
          />
        </div>
        {mode === "company" ?
          <SelectWithCustom
            name="industry"
            label="Industry Focus"
            placeholder="Select or add custom"
            options={[
              "Healthcare Providers & Clinics",
              "Retail & E-commerce Businesses",
              "Manufacturing & Supply Chain",
              "Professional Services (Legal, Consulting, HR)",
              "Small and Medium-Sized Enterprises",
              "Regional Small Business Leaders",
            ]}
            disabled={isLoading}
          />
          :
          <SelectWithCustom
            name="background"
            label="What defines you the best"
            placeholder="Select or add custom"
            options={["Developer", "Marketer", "Recruiter", "Product Manager", "Content Creator"]}
            disabled={isLoading}
          />}
      </div>

      {mode === "company" && <div className="grid gap-2">
        <Label htmlFor="usp">Which USP of Consultadd do you want to highlight? (Optional)</Label>
        <Input
          id="usp"
          name="usp"
          placeholder="e.g. Rapid deployment, tailored solutions, user-friendly design, accessible pricing"
          disabled={isLoading}
        />
      </div>}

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
