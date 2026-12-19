"use client"

import { useState } from "react"
import { ContactRound, RefreshCw } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/reui/avatar"
import { Button } from "@/components/reui/button"
import { Separator } from "@/components/reui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/reui/sheet"
import { Skeleton } from "@/components/reui/skeleton"
import type { WhatsAppContactProfile } from "../context/WhatsAppStudioTypes"
import { getInitials } from "./whatsAppMessageRules"

function profileValue(profile: WhatsAppContactProfile, key: string): string | null {
  const value = profile.businessProfile?.[key]
  return typeof value === "string" && value.trim() ? value : null
}

function BusinessProfile({ profile }: { profile: WhatsAppContactProfile }) {
  const email = profileValue(profile, "email")
  const address = profileValue(profile, "address")
  const description = profileValue(profile, "description")
  const websites = profile.businessProfile?.websites
  const categories = profile.businessProfile?.categories
  const categoryNames = Array.isArray(categories)
    ? categories
        .map((item) =>
          item && typeof item === "object" && "name" in item && typeof item.name === "string"
            ? item.name
            : null,
        )
        .filter((name): name is string => Boolean(name))
    : []
  const websiteList = Array.isArray(websites)
    ? websites.filter((website): website is string => typeof website === "string")
    : []

  if (!email && !address && !description && !websiteList.length && !categoryNames.length) return null

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">Perfil comercial</h3>
      {description ? <ProfileRow label="Descrição" value={description} /> : null}
      {email ? <ProfileRow label="E-mail" value={email} /> : null}
      {address ? <ProfileRow label="Endereço" value={address} /> : null}
      {categoryNames.length ? <ProfileRow label="Categoria" value={categoryNames.join(", ")} /> : null}
      {websiteList.map((website) => (
        <ProfileRow key={website} label="Site" value={website} />
      ))}
    </section>
  )
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="break-words text-sm">{value}</span>
    </div>
  )
}

export function WhatsAppContactProfileSheet({
  conversationId,
  title,
  phone,
  currentAvatar,
  onLoad,
}: {
  conversationId: string
  title: string
  phone: string
  currentAvatar: string | null
  onLoad: (conversationId: string) => Promise<WhatsAppContactProfile>
}) {
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState<WhatsAppContactProfile | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadProfile() {
    setIsLoading(true)
    setError(null)
    try {
      setProfile(await onLoad(conversationId))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Não foi possível consultar o perfil")
    } finally {
      setIsLoading(false)
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (nextOpen && !profile) void loadProfile()
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 gap-1.5"
        onClick={() => handleOpenChange(true)}
      >
        <ContactRound data-icon="inline-start" />
        Verificar perfil
      </Button>
      <SheetContent side="right" className="flex w-[min(100vw,24rem)] flex-col gap-0 p-0">
        <SheetHeader className="gap-1 border-b p-5 pr-14 text-left">
          <SheetTitle>Perfil do contato</SheetTitle>
          <SheetDescription>Informações consultadas diretamente no WhatsApp.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-5">
          {isLoading ? (
            <div aria-label="Carregando perfil" className="flex flex-col gap-3">
              <Skeleton className="size-16 rounded-full" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          ) : error ? (
            <div role="alert" className="flex flex-col items-start gap-3">
              <p className="text-sm text-destructive">{error}</p>
              <Button type="button" variant="outline" className="min-h-11" onClick={() => void loadProfile()}>
                <RefreshCw data-icon="inline-start" />
                Tentar novamente
              </Button>
            </div>
          ) : profile ? (
            profile.isOnWhatsApp ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar size="lg">
                    <AvatarImage src={profile.avatar ?? currentAvatar ?? undefined} alt="" />
                    <AvatarFallback>{getInitials(profile.pushName ?? title, phone)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <h2 className="truncate font-heading text-base font-semibold">
                      {profile.pushName ?? profile.contactName ?? title}
                    </h2>
                    <p className="text-sm text-muted-foreground">+{profile.phone ?? phone}</p>
                  </div>
                </div>
                <div className="flex flex-col gap-3">
                  {profile.contactName ? <ProfileRow label="Nome salvo" value={profile.contactName} /> : null}
                  {profile.pushName ? <ProfileRow label="Nome público" value={profile.pushName} /> : null}
                  {profile.username ? <ProfileRow label="Nome de usuário" value={`@${profile.username}`} /> : null}
                  {profile.status ? <ProfileRow label="Recado" value={profile.status} /> : null}
                  <ProfileRow
                    label="Tipo de conta"
                    value={profile.isOfficial ? "WhatsApp Business oficial" : profile.isBusiness ? "WhatsApp Business" : "WhatsApp"}
                  />
                </div>
                {profile.businessProfile ? (
                  <>
                    <Separator />
                    <BusinessProfile profile={profile} />
                  </>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 self-start px-0"
                  disabled={isLoading}
                  onClick={() => void loadProfile()}
                >
                  <RefreshCw data-icon="inline-start" />
                  Atualizar informações
                </Button>
              </>
            ) : (
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium">Este número não está no WhatsApp</p>
                <p className="text-sm text-muted-foreground">+{profile.phone ?? phone}</p>
              </div>
            )
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
