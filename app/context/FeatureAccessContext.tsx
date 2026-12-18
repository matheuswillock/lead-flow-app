"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { useUserContext } from "./UserContext"
import { useTeamContext } from "./TeamContext"
import { API_CLIENT_BASE } from "@/lib/route-map";

export interface UserRoleData {
  isMaster: boolean
  role: string
  functions: string[]
  canCreateAccountUsers: boolean
  canManageAccountTeams: boolean
  userTypeSlug: string
  memberProActive: boolean
  memberProExpiresAt: string | null
}

const DEFAULT_USER_ROLE: UserRoleData = {
  isMaster: false,
  role: "operator",
  functions: [],
  canCreateAccountUsers: false,
  canManageAccountTeams: false,
  userTypeSlug: "common",
  memberProActive: false,
  memberProExpiresAt: null,
}
// Acesso a features muda raramente (mutações no backoffice) — TTL longo e sem
// polling por intervalo. O refresh acontece em focus/visibility (dedupado pelo
// TTL) e via refresh() manual após mutações.
const ACCESS_CACHE_TTL_MS = 10 * 60_000
// Após 401 (sessão ausente no proxy), evita storm em focus/visibility/effect.
const AUTH_FAIL_COOLDOWN_MS = 60_000

export interface WaitlistFeatureSummary {
  slug: string
  name: string
  description: string | null
}

interface FeatureAccessContextValue {
  slugs: string[]
  betaSlugs: string[]
  betaLabelSlugs: string[]
  waitlistSlugs: string[]
  comingSoonSlugs: string[]
  waitlistFeatures: WaitlistFeatureSummary[]
  userRole: UserRoleData
  isLoading: boolean
  hasAccess: (slug: string) => boolean
  isBeta: (slug: string) => boolean
  showsBetaLabel: (slug: string) => boolean
  isWaitlist: (slug: string) => boolean
  isComingSoon: (slug: string) => boolean
  getWaitlistFeature: (slug: string) => WaitlistFeatureSummary | null
  refresh: (force?: boolean) => Promise<void>
}

const FeatureAccessContext = createContext<FeatureAccessContextValue | undefined>(undefined)

export interface FeatureAccessInitialData {
  slugs: string[]
  betaSlugs: string[]
  betaLabelSlugs: string[]
  waitlistSlugs?: string[]
  comingSoonSlugs?: string[]
  waitlistFeatures?: WaitlistFeatureSummary[]
  userRole: UserRoleData | null
  /** Chave da resolução server-side, para invalidar se o time ativo divergir. */
  profileId: string
  teamId: string | null
}

interface FeatureAccessProviderProps {
  children: ReactNode
  /** Dados resolvidos no servidor (layout) — evita o fetch inicial no cliente. */
  initialAccess?: FeatureAccessInitialData | null
}

export function FeatureAccessProvider({ children, initialAccess = null }: FeatureAccessProviderProps) {
  const { user } = useUserContext()
  const { activeTeamId } = useTeamContext()
  const [slugs, setSlugs] = useState<string[]>(initialAccess?.slugs ?? [])
  const [betaSlugs, setBetaSlugs] = useState<string[]>(initialAccess?.betaSlugs ?? [])
  const [betaLabelSlugs, setBetaLabelSlugs] = useState<string[]>(initialAccess?.betaLabelSlugs ?? [])
  const [waitlistSlugs, setWaitlistSlugs] = useState<string[]>(initialAccess?.waitlistSlugs ?? [])
  const [comingSoonSlugs, setComingSoonSlugs] = useState<string[]>(initialAccess?.comingSoonSlugs ?? [])
  const [waitlistFeatures, setWaitlistFeatures] = useState<WaitlistFeatureSummary[]>(
    initialAccess?.waitlistFeatures ?? []
  )
  const [userRole, setUserRole] = useState<UserRoleData>(initialAccess?.userRole ?? DEFAULT_USER_ROLE)
  const [isLoading, setIsLoading] = useState(!initialAccess)
  const lastRequestKeyRef = useRef<string>(
    initialAccess ? `${initialAccess.profileId}:${initialAccess.teamId ?? "no-team"}` : ""
  )
  const lastFetchedAtRef = useRef<number>(initialAccess ? Date.now() : 0)
  const hasResolvedAccessRef = useRef(!!initialAccess)
  const inFlightRef = useRef(false)
  const fetchGenerationRef = useRef(0)
  const authBlockedUntilRef = useRef(0)

  const matchesInitialAccess = useCallback(() => {
    if (!initialAccess || !user?.id) return false
    return (
      initialAccess.profileId === user.id &&
      initialAccess.teamId === (activeTeamId ?? null)
    )
  }, [activeTeamId, initialAccess, user?.id])

  const fetchAccess = useCallback(
    async (force = false) => {
      if (!user?.supabaseId || !user.id) {
        // Não apaga bootstrap SSR se o user ainda não hidratou — evita refetch em cascata.
        if (hasResolvedAccessRef.current || matchesInitialAccess()) {
          setIsLoading(false)
          return
        }
        setSlugs([])
        setBetaSlugs([])
        setBetaLabelSlugs([])
        setWaitlistSlugs([])
        setComingSoonSlugs([])
        setWaitlistFeatures([])
        setUserRole(DEFAULT_USER_ROLE)
        lastRequestKeyRef.current = ""
        lastFetchedAtRef.current = 0
        hasResolvedAccessRef.current = false
        setIsLoading(false)
        return
      }

      if (!force && Date.now() < authBlockedUntilRef.current) {
        return
      }

      const requestKey = `${user.id}:${activeTeamId ?? "no-team"}`
      const isSameRequest = lastRequestKeyRef.current === requestKey
      const requestKeyChanged = !isSameRequest && lastRequestKeyRef.current !== ""
      const isFresh = Date.now() - lastFetchedAtRef.current < ACCESS_CACHE_TTL_MS
      if (!force && isSameRequest && isFresh) {
        return
      }

      // Bootstrap do layout já resolveu o mesmo escopo — não refaz no mount.
      if (!force && matchesInitialAccess() && isSameRequest && isFresh) {
        return
      }

      if (inFlightRef.current && !force && !requestKeyChanged) return

      if (requestKeyChanged) {
        hasResolvedAccessRef.current = false
        setSlugs([])
        setBetaSlugs([])
        setBetaLabelSlugs([])
        setWaitlistSlugs([])
        setComingSoonSlugs([])
        setWaitlistFeatures([])
        setUserRole(DEFAULT_USER_ROLE)
        setIsLoading(true)
      } else if (!hasResolvedAccessRef.current) {
        setIsLoading(true)
      }

      const generation = ++fetchGenerationRef.current
      inFlightRef.current = true

      try {
        const response = await fetch(`${API_CLIENT_BASE}/features/access`, {
          headers: activeTeamId ? { "x-team-id": activeTeamId } : undefined,
          cache: "no-store",
        })
        const output = await response.json()

        if (generation !== fetchGenerationRef.current) {
          return
        }

        if (response.status === 401) {
          // Cooldown: focus/visibility/effect não devem martelar 401.
          authBlockedUntilRef.current = Date.now() + AUTH_FAIL_COOLDOWN_MS
          lastRequestKeyRef.current = requestKey
          lastFetchedAtRef.current = Date.now()
          // Mantém SSR/último resultado válido em vez de zerar a sidebar.
          return
        }

        if (!response.ok || !output.isValid) {
          // Falha não-auth: marca fetch para não loopar no mesmo tick de focus.
          lastRequestKeyRef.current = requestKey
          lastFetchedAtRef.current = Date.now()
          if (!hasResolvedAccessRef.current) {
            setSlugs([])
            setBetaSlugs([])
            setBetaLabelSlugs([])
            setWaitlistSlugs([])
            setComingSoonSlugs([])
            setWaitlistFeatures([])
            setUserRole(DEFAULT_USER_ROLE)
          }
          return
        }

        authBlockedUntilRef.current = 0
        lastRequestKeyRef.current = requestKey
        lastFetchedAtRef.current = Date.now()
        setSlugs(Array.isArray(output.result?.slugs) ? output.result.slugs : [])
        setBetaSlugs(Array.isArray(output.result?.betaSlugs) ? output.result.betaSlugs : [])
        setBetaLabelSlugs(Array.isArray(output.result?.betaLabelSlugs) ? output.result.betaLabelSlugs : [])
        setWaitlistSlugs(Array.isArray(output.result?.waitlistSlugs) ? output.result.waitlistSlugs : [])
        setComingSoonSlugs(
          Array.isArray(output.result?.comingSoonSlugs) ? output.result.comingSoonSlugs : []
        )
        setWaitlistFeatures(
          Array.isArray(output.result?.waitlistFeatures) ? output.result.waitlistFeatures : []
        )
        const rawRole = output.result?.userRole
        setUserRole(rawRole && typeof rawRole === "object" ? (rawRole as UserRoleData) : DEFAULT_USER_ROLE)
      } catch (error) {
        console.error("[FeatureAccessContext] Erro ao carregar acesso:", error)
        if (generation !== fetchGenerationRef.current) {
          return
        }
        lastRequestKeyRef.current = requestKey
        lastFetchedAtRef.current = Date.now()
        if (!hasResolvedAccessRef.current) {
          setSlugs([])
          setBetaSlugs([])
          setBetaLabelSlugs([])
          setWaitlistSlugs([])
          setComingSoonSlugs([])
          setWaitlistFeatures([])
          setUserRole(DEFAULT_USER_ROLE)
        }
      } finally {
        if (generation !== fetchGenerationRef.current) {
          return
        }
        hasResolvedAccessRef.current = true
        setIsLoading(false)
        inFlightRef.current = false
      }
    },
    [activeTeamId, matchesInitialAccess, user?.id, user?.supabaseId]
  )

  useEffect(() => {
    if (matchesInitialAccess() && hasResolvedAccessRef.current) {
      return
    }
    void fetchAccess()
  }, [fetchAccess, matchesInitialAccess])

  useEffect(() => {
    if (!user?.supabaseId) return

    // O cache do servidor atende retornos de foco sem manter grants de beta
    // desatualizados no provider já montado.
    const refreshAccess = () => {
      if (document.visibilityState !== "visible") return
      if (Date.now() < authBlockedUntilRef.current) return
      lastFetchedAtRef.current = 0
      void fetchAccess()
    }

    window.addEventListener("focus", refreshAccess)
    document.addEventListener("visibilitychange", refreshAccess)

    return () => {
      window.removeEventListener("focus", refreshAccess)
      document.removeEventListener("visibilitychange", refreshAccess)
    }
  }, [fetchAccess, user?.supabaseId])

  const hasAccess = useCallback((slug: string) => slugs.includes(slug), [slugs])
  const isBeta = useCallback((slug: string) => betaSlugs.includes(slug), [betaSlugs])
  const showsBetaLabel = useCallback((slug: string) => betaLabelSlugs.includes(slug), [betaLabelSlugs])
  const isWaitlist = useCallback((slug: string) => waitlistSlugs.includes(slug), [waitlistSlugs])
  const isComingSoon = useCallback((slug: string) => comingSoonSlugs.includes(slug), [comingSoonSlugs])
  const getWaitlistFeature = useCallback(
    (slug: string) => waitlistFeatures.find((item) => item.slug === slug) ?? null,
    [waitlistFeatures]
  )

  const value = useMemo<FeatureAccessContextValue>(
    () => ({
      slugs,
      betaSlugs,
      betaLabelSlugs,
      waitlistSlugs,
      comingSoonSlugs,
      waitlistFeatures,
      userRole,
      isLoading,
      hasAccess,
      isBeta,
      showsBetaLabel,
      isWaitlist,
      isComingSoon,
      getWaitlistFeature,
      refresh: async (force = true) => {
        if (force) {
          authBlockedUntilRef.current = 0
        }
        await fetchAccess(force)
      },
    }),
    [
      slugs,
      betaSlugs,
      betaLabelSlugs,
      waitlistSlugs,
      comingSoonSlugs,
      waitlistFeatures,
      userRole,
      isLoading,
      hasAccess,
      isBeta,
      showsBetaLabel,
      isWaitlist,
      isComingSoon,
      getWaitlistFeature,
      fetchAccess,
    ]
  )

  return <FeatureAccessContext.Provider value={value}>{children}</FeatureAccessContext.Provider>
}

export function useFeatureAccess() {
  const context = useContext(FeatureAccessContext)
  if (!context) {
    throw new Error("useFeatureAccess must be used within FeatureAccessProvider")
  }
  return context
}

/** Safe outside FeatureAccessProvider (e.g. backoffice-hosted product email UI). */
export function useOptionalFeatureAccess(): FeatureAccessContextValue | null {
  return useContext(FeatureAccessContext) ?? null
}
