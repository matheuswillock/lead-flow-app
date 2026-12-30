"use client"

import { Fragment } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { Separator } from '@/components/reui/separator'
import { SidebarTrigger } from '@/components/reui/sidebar'
import { ThemeToggle } from '@/components/theme-toggle'
import { NotificationsDropdown, type NotificationFeedItem } from '@/components/examples/c-dropdown-menu-11'
import { useNotifications } from '@/app/[supabaseId]/notifications/features/context/NotificationsHook'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/reui/breadcrumb'
import { usePageBreadcrumb } from '@/app/context/PageBreadcrumbContext'

const EMAIL_SECTION_LABELS: Record<string, string> = {
  templates: 'Templates',
  contatos: 'Contatos',
  campanhas: 'Campanhas',
  historico: 'Histórico',
  analytics: 'Analytics',
  configuracoes: 'Configurações',
}

const STUDIO_BOT_SECTION_LABELS: Record<string, string> = {
  canal: 'Canal e perfil',
  conversas: 'Conversas',
  vinculacoes: 'Vinculações',
  verificacoes: 'Verificações',
  ops: 'Ops / Host',
  ia: 'IA',
}

export function SiteHeader() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { override } = usePageBreadcrumb()
  const pathSegments = (pathname || '/').split('/').filter(Boolean)

  // pathSegments: [supabaseId, section, subsection?, id?]
  const supabaseId = pathSegments[0] ?? ''
  const section = pathSegments[1] ?? ''
  const subsection = pathSegments[2] ?? ''
  const deepSegment = pathSegments[3] ?? ''

  const isEmailSection = section === 'email'
  const isPerformanceSection = section === 'performance'
  const isFormsSection = section === 'forms'
  const isLandingPagesSection = section === 'landing-pages'
  const isPlanSimulatorSection = section === 'pme-simulador'
  const isBackofficeClientDetails =
    pathSegments[0] === 'backoffice' && pathSegments[1] === 'clients' && Boolean(pathSegments[2])
  const isBackofficeStudioBot =
    pathSegments[0] === 'backoffice' && pathSegments[1] === 'studio-bot'
  const studioBotSection = isBackofficeStudioBot ? (pathSegments[2] ?? '') : ''
  const studioBotSectionLabel = studioBotSection
    ? STUDIO_BOT_SECTION_LABELS[studioBotSection]
    : null

  const routeName = pathSegments.length >= 2 ? pathSegments[1] : pathSegments[0] || ''
  const titleMap: Record<string, string> = {
    dashboard: 'Dashboard',
    crm: 'CRM',
    discador: 'Discador',
    board: 'Board',
    pipeline: 'Pipeline',
    calendar: 'Calendário',
    account: 'Account',
    subscription: 'Assinatura',
    'manager-users': 'Usuários e times',
    teams: 'Configurações dos times',
    notifications: 'Notificações',
    whatsapp: 'WhatsApp Studio',
    clients: 'Clientes',
    payments: 'Pagamentos',
    users: 'Usuários',
  }
  const currentTitle = titleMap[routeName] ?? ''

  const backofficeClientName = searchParams.get('name') || 'Usuário'
  const detailsTab = searchParams.get('tab') === 'invoices' ? 'Faturas' : 'Times'

  const emailBaseHref = `/${supabaseId}/email`
  const performanceBaseHref = `/${supabaseId}/performance`
  const formsBaseHref = `/${supabaseId}/forms`
  const landingPagesBaseHref = `/${supabaseId}/landing-pages`

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b box-border transition-[height] ease-linear">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />

        {section === 'whatsapp' && subsection === 'configuracoes' ? (
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">
                <BreadcrumbLink asChild><Link href={`/${supabaseId}/whatsapp`}>WhatsApp Studio</Link></BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem><BreadcrumbPage>Configurações</BreadcrumbPage></BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : isEmailSection ? (
          <Breadcrumb>
            <BreadcrumbList>
              {subsection && EMAIL_SECTION_LABELS[subsection] ? (
                <>
                  <BreadcrumbItem className="hidden md:block">
                    <BreadcrumbLink asChild>
                      <Link href={`${emailBaseHref}/${subsection}`}>
                        {EMAIL_SECTION_LABELS[subsection]}
                      </Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  {deepSegment && (
                    <>
                      <BreadcrumbSeparator className="hidden md:block" />
                      <BreadcrumbItem>
                        <BreadcrumbPage>
                          {override?.label ?? (deepSegment === 'new' ? 'Novo template' : 'Editar template')}
                        </BreadcrumbPage>
                      </BreadcrumbItem>
                    </>
                  )}
                  {!deepSegment && (
                    <BreadcrumbItem className="md:hidden">
                      <BreadcrumbPage>{EMAIL_SECTION_LABELS[subsection]}</BreadcrumbPage>
                    </BreadcrumbItem>
                  )}
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>E-mail</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
        ) : isLandingPagesSection ? (
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block"><BreadcrumbLink asChild><Link href={formsBaseHref}>Formulários</Link></BreadcrumbLink></BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem className="hidden md:block"><BreadcrumbLink asChild><Link href={landingPagesBaseHref}>Landing pages</Link></BreadcrumbLink></BreadcrumbItem>
              {subsection ? <><BreadcrumbSeparator className="hidden md:block" /><BreadcrumbItem><BreadcrumbPage>{subsection === 'new' ? 'Nova landing' : 'Gerenciar'}</BreadcrumbPage></BreadcrumbItem></> : null}
            </BreadcrumbList>
          </Breadcrumb>
        ) : isFormsSection ? (
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">
                <BreadcrumbLink asChild>
                  <Link href={`/${supabaseId}/integrations`}>Integrações</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              {subsection ? (
                <>
                  <BreadcrumbItem className="hidden md:block">
                    <BreadcrumbLink asChild><Link href={formsBaseHref}>Formulários</Link></BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem><BreadcrumbPage>{override?.label ?? (subsection === 'new' ? 'Novo formulário' : 'Editar formulário')}</BreadcrumbPage></BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem><BreadcrumbPage>Formulários</BreadcrumbPage></BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
        ) : isPerformanceSection && subsection === 'reunioes-realizadas' ? (
          <Breadcrumb>
            <BreadcrumbList>
              <BreadcrumbItem className="hidden md:block">
                <BreadcrumbLink asChild>
                  <Link href={performanceBaseHref}>Performance</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator className="hidden md:block" />
              <BreadcrumbItem>
                <BreadcrumbPage>
                  {override?.label ?? 'Reuniões realizadas'}
                </BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : isBackofficeStudioBot ? (
          <Breadcrumb>
            <BreadcrumbList>
              {studioBotSectionLabel ? (
                <>
                  <BreadcrumbItem className="hidden md:block">
                    <BreadcrumbLink asChild>
                      <Link href="/backoffice/studio-bot">Bethânia</Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="hidden md:block" />
                  <BreadcrumbItem>
                    <BreadcrumbPage>{studioBotSectionLabel}</BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage>Bethânia</BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>
        ) : isBackofficeClientDetails ? (
          <Breadcrumb className="hidden md:block">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink asChild>
                  <Link href="/backoffice/clients">Clientes</Link>
                </BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{backofficeClientName}</BreadcrumbPage>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{detailsTab}</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        ) : isPlanSimulatorSection ? (
          <PlanSimulatorBreadcrumb />
        ) : (
          <span className="text-sm font-semibold">{currentTitle}</span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {/* O backoffice usa este header fora do NotificationsProvider (que vive em /[supabaseId]). */}
          {supabaseId && supabaseId !== 'backoffice' && <HeaderNotifications supabaseId={supabaseId} />}
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

/** Breadcrumb do simulador: itens linkáveis (trilha) e a tela atual, definidos pela própria página via contexto. */
function PlanSimulatorBreadcrumb() {
  const { override } = usePageBreadcrumb()
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {(override?.trail ?? []).map((item) => (
          <Fragment key={item.href + item.label}>
            <BreadcrumbItem className="hidden md:block">
              <BreadcrumbLink asChild>
                <Link href={item.href} onClick={item.onClick}>{item.label}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden md:block" />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{override?.label ?? 'Simulador de Planos'}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

const HEADER_NOTIFICATIONS_PREVIEW = 5
const HEADER_DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Sao_Paulo',
})

function HeaderNotifications({ supabaseId }: { supabaseId: string }) {
  const { notifications, unreadCount, markAllAsRead } = useNotifications()
  const items: NotificationFeedItem[] = notifications
    .slice(0, HEADER_NOTIFICATIONS_PREVIEW)
    .map((notification) => ({
      id: notification.id,
      message: notification.message,
      time: HEADER_DATE_FORMAT.format(new Date(notification.createdAt)),
      unread: !notification.isRead,
    }))

  return (
    <NotificationsDropdown
      items={items}
      unreadCount={unreadCount}
      onMarkAllAsRead={() => void markAllAsRead()}
      viewAllHref={`/${supabaseId}/notifications`}
    />
  )
}
