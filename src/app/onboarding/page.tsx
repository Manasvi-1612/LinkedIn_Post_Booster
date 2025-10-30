"use client"

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Spinner } from '@/components/ui/spinner'

const Page = () => {
    const [url, setUrl] = useState<string>("")
    const [isLoading, setIsLoading] = useState(false)
    const router = useRouter()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (isLoading) return
        setIsLoading(true)

        try {
            const res = await fetch("/api/onboarding", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url }),
            })

            if (res.ok) {
                router.push("/")
            } else {
                const errorData = await res.json()
                console.log("Error:", errorData)
            }
        } catch (error) {
            console.error("Request failed:", error)
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <div className='h-screen flex items-center justify-center'>
            <div className="w-full max-w-sm space-y-2">
                <Card >
                    <CardHeader>
                        <CardTitle>LinkedIn Profile</CardTitle>
                        <CardDescription>
                            Drop your LinkedIn profile link to get started
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit}>
                            <Input
                                id="url"
                                type="url"
                                placeholder="https://www.linkedin.com/in/your-profile"
                                value={url}
                                onChange={(e) => setUrl(e.target.value)}
                                required
                            />

                            <div className="flex gap-2 justify-end mt-4">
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
                        </form>
                    </CardContent>
                </Card>

                {isLoading && <Button disabled size="sm" className='w-full'>
                    <Spinner />
                    Loading your profile...
                </Button>}
            </div>

        </div>
    )
}

export default Page
