"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, Copy, ExternalLink, Loader2, MessageCircle, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import type {
  BackofficeProposalItem,
  BackofficeProposalLeadOption,
  BackofficeProposalProductOption,
  CreateBackofficeProposalPayload,
  ProposalDeliverableDraft,
} from "../context/BackofficeProposalsTypes"
import { backofficeProposalsService } from "../services/BackofficeProposalsService"

type WizardStep = 1 | 2 | 3 | 4

type DeliverableRow = {
  title: string
  volume: string
  description: string
  estimate: string
  amountReais: string
}

const DEFAULT_DELIVERABLE: DeliverableRow = {
  title: "",
  volume: "",
  description: "",
  estimate: "",
  amountReais: "",
}

function parseReaisToCents(raw: string): number {
  const cleaned = raw.replace(/[^\d.,]/g, "").trim()
  if (!cleaned) return 0
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned
  const value = Number(normalized)
  if (!Number.isFinite(value) || value < 0) return 0
  return Math.round(value * 100)
}

function formatCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100)
}

function buildLeadWhatsAppUrl(phone: string | null | undefined, message: string): string {
  const digits = (phone ?? "").replace(/\D/g, "")
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits
  const base = normalized.length >= 12 ? `https://wa.me/${normalized}` : "https://wa.me/"
  return `${base}?text=${encodeURIComponent(message)}`
}

function billingCycleForMonths(months: number): string | null {
  switch (months) {
    case 1:
      return "monthly"
    case 3:
      return "quarterly"
    case 4:
      return "quadrimester"
    case 6:
      return "semiannual"
    case 12:
      return "annual"
    default:
      return null
  }
}

function resolveOptionMaxInstallments(
  product: BackofficeProposalProductOption | null,
  termMonths: number
): number | null {
  const rules = (product?.paymentRules ?? []).filter((r) => r.paymentMethod === "CREDIT_CARD")
  if (rules.length === 0) return null
  const cycle = billingCycleForMonths(termMonths)
  const matched = cycle ? rules.find((r) => r.billingCycle === cycle) : undefined
  if (matched) return matched.canInstallment ? Math.max(1, matched.maxInstallments) : 1
  const installable = rules.filter((r) => r.canInstallment && r.maxInstallments >= 1)
  if (installable.length === 0) return 1
  return Math.max(...installable.map((r) => r.maxInstallments))
}

export function BackofficeProposalWizardDialog({
  open,
  onOpenChange,
  initialLead = null,
  leads: externalLeads,
  products: externalProducts,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialLead?: BackofficeProposalLeadOption | null
  leads?: BackofficeProposalLeadOption[]
  products?: BackofficeProposalProductOption[]
  onCreated?: (proposal: BackofficeProposalItem) => void
}) {
  const [step, setStep] = useState<WizardStep>(1)
  const [leads, setLeads] = useState<BackofficeProposalLeadOption[]>(externalLeads ?? [])
  const [products, setProducts] = useState<BackofficeProposalProductOption[]>(externalProducts ?? [])
  const [isLoadingOptions, setIsLoadingOptions] = useState(false)

  // Etapa 1 — Para quem é + Produto
  const [leadId, setLeadId] = useState("")
  const [recipientsText, setRecipientsText] = useState("")
  const [title, setTitle] = useState("")
  const [productMode, setProductMode] = useState<"existing" | "new">("existing")
  const [productId, setProductId] = useState("")
  const [newProductName, setNewProductName] = useState("")
  const [newProductType, setNewProductType] = useState<"PLAN" | "ADDON">("ADDON")
  const [newProductDescription, setNewProductDescription] = useState("")

  // Etapa 2 — O que vai ser ofertado + Custo total
  const [deliverables, setDeliverables] = useState<DeliverableRow[]>([{ ...DEFAULT_DELIVERABLE }])
  const [termMonths, setTermMonths] = useState("3")
  const [maxInstallments, setMaxInstallments] = useState("6")
  const [totalOverrideReais, setTotalOverrideReais] = useState("")

  // Etapa 3 — Prazo (padrão 7 dias) + WhatsApp
  const [validityDays, setValidityDays] = useState("7")
  const [whatsappPhone, setWhatsappPhone] = useState("11939534668")
  const [whatsappMessage, setWhatsappMessage] = useState("")

  // Etapa 4 — Resultado
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [createdProposal, setCreatedProposal] = useState<BackofficeProposalItem | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!open) return

    setStep(1)
    setLeadId(initialLead?.id ?? "")
    setRecipientsText(initialLead?.name ?? "")
    setTitle("")
    setProductMode("existing")
    setProductId("")
    setNewProductName("")
    setNewProductType("ADDON")
    setNewProductDescription("")
    setDeliverables([{ ...DEFAULT_DELIVERABLE }])
    setTermMonths("3")
    setMaxInstallments("6")
    setTotalOverrideReais("")
    setValidityDays("7")
    setWhatsappPhone("11939534668")
    setWhatsappMessage("")
    setCreatedProposal(null)
    setCopied(false)

    if (externalLeads) setLeads(externalLeads)
    if (externalProducts) setProducts(externalProducts)

    if (!externalLeads || !externalProducts) {
      setIsLoadingOptions(true)
      Promise.all([
        externalLeads ? Promise.resolve(externalLeads) : backofficeProposalsService.listLeads(),
        externalProducts ? Promise.resolve(externalProducts) : backofficeProposalsService.listProducts(),
      ])
        .then(([loadedLeads, loadedProducts]) => {
          setLeads(loadedLeads)
          setProducts(loadedProducts)
        })
        .catch((error) => {
          console.error("[BackofficeProposalWizardDialog][loadOptions]", error)
          toastUserError(error)
        })
        .finally(() => setIsLoadingOptions(false))
    }
  }, [open, initialLead, externalLeads, externalProducts])

  const selectedLead = useMemo(
    () => initialLead ?? leads.find((item) => item.id === leadId) ?? null,
    [initialLead, leads, leadId]
  )

  const selectedProduct = useMemo(
    () => (productMode === "existing" ? products.find((item) => item.id === productId) ?? null : null),
    [productMode, products, productId]
  )

  const productInstallmentLimit = useMemo(() => {
    const months = Math.max(1, Number.parseInt(termMonths, 10) || 3)
    return resolveOptionMaxInstallments(selectedProduct, months)
  }, [selectedProduct, termMonths])

  useEffect(() => {
    if (productInstallmentLimit !== null) {
      setMaxInstallments(String(productInstallmentLimit))
    }
  }, [productInstallmentLimit])

  const deliverablesSumCents = useMemo(
    () => deliverables.reduce((sum, row) => sum + parseReaisToCents(row.amountReais), 0),
    [deliverables]
  )

  const effectiveTotalCents = useMemo(() => {
    const override = parseReaisToCents(totalOverrideReais)
    return override > 0 ? override : deliverablesSumCents
  }, [totalOverrideReais, deliverablesSumCents])

  function handleSelectLead(nextLeadId: string) {
    if (nextLeadId === "__none__") {
      setLeadId("")
      return
    }
    setLeadId(nextLeadId)
    const found = leads.find((item) => item.id === nextLeadId)
    if (found && !recipientsText.trim()) {
      setRecipientsText(found.name)
    }
  }

  function updateDeliverable(index: number, patch: Partial<DeliverableRow>) {
    setDeliverables((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function addDeliverable() {
    setDeliverables((prev) => [...prev, { ...DEFAULT_DELIVERABLE }])
  }

  function removeDeliverable(index: number) {
    setDeliverables((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  function canProceedStep1(): boolean {
    if (!recipientsText.trim()) return false
    if (productMode === "existing") return Boolean(productId)
    return Boolean(newProductName.trim())
  }

  function canProceedStep2(): boolean {
    const hasTitle = deliverables.some((row) => row.title.trim().length > 0)
    return hasTitle && effectiveTotalCents > 0
  }

  async function handleSubmit() {
    if (isSubmitting) return
    const recipients = recipientsText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)

    const parsedDeliverables: ProposalDeliverableDraft[] = deliverables
      .filter((row) => row.title.trim().length > 0)
      .map((row) => ({
        title: row.title.trim(),
        volume: row.volume.trim() || "Sob medida",
        description: row.description.trim() || "Entrega dedicada para a operação do corretor.",
        estimate: row.estimate.trim() || "Acompanhamento contínuo",
        totalCents: parseReaisToCents(row.amountReais),
      }))

    const days = Math.max(1, Number.parseInt(validityDays, 10) || 7)

    const payload: CreateBackofficeProposalPayload = {
      leadId: leadId || null,
      productId: productMode === "existing" ? productId : null,
      newProduct:
        productMode === "new"
          ? {
              name: newProductName.trim(),
              type: newProductType,
              description: newProductDescription.trim() || null,
              maxInstallments: Math.max(1, Number.parseInt(maxInstallments, 10) || 6),
            }
          : null,
      title: title.trim() || undefined,
      recipients,
      deliverables: parsedDeliverables,
      inclusions: ["Acesso ao Corretor Studio"],
      termMonths: Math.max(1, Number.parseInt(termMonths, 10) || 3),
      totalCents: effectiveTotalCents,
      maxInstallments: Math.max(1, Number.parseInt(maxInstallments, 10) || 6),
      validityDays: days,
      whatsappPhone: whatsappPhone.trim(),
      whatsappMessage: whatsappMessage.trim() || undefined,
    }

    setIsSubmitting(true)
    try {
      const created = await backofficeProposalsService.createProposal(payload)
      setCreatedProposal(created)
      setStep(4)
      onCreated?.(created)
      toast.success("Proposta criada com sucesso")
    } catch (error) {
      console.error("[BackofficeProposalWizardDialog][handleSubmit]", error)
      toastUserError(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCopyLink() {
    if (!createdProposal) return
    await navigator.clipboard.writeText(createdProposal.shareUrl)
    setCopied(true)
    toast.success("Link da proposta copiado")
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSendWhatsApp() {
    if (!createdProposal) return
    const text = `Olá ${createdProposal.recipients.join(", ")}! Segue o link da sua proposta comercial no Corretor Studio (válida por ${validityDays || 7} dias): ${createdProposal.shareUrl}`
    const url = buildLeadWhatsAppUrl(selectedLead?.phone ?? createdProposal.leadPhone, text)
    window.open(url, "_blank", "noopener,noreferrer")
    try {
      const updated = await backofficeProposalsService.markSent(createdProposal.id)
      setCreatedProposal(updated)
      onCreated?.(updated)
    } catch {
      // Não bloqueia abertura do WhatsApp
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {step === 4 ? "Proposta pronta para envio" : `Nova proposta comercial · Etapa ${step} de 3`}
          </DialogTitle>
          <DialogDescription>
            {step === 1 && "Defina para quem é a proposta e vincule um produto existente ou crie um novo."}
            {step === 2 && "Informe o que será ofertado, o custo total e as condições. O Corretor Studio vai incluso por padrão."}
            {step === 3 && "Configure o prazo de validade (padrão de 7 dias) e o WhatsApp do CTA."}
            {step === 4 && "Copie o link exclusivo ou envie diretamente para o cliente no WhatsApp."}
          </DialogDescription>
        </DialogHeader>

        {isLoadingOptions ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            Carregando leads e produtos...
          </div>
        ) : null}

        {!isLoadingOptions && step === 1 ? (
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="proposal-lead">Lead vinculado (opcional)</Label>
              <Select value={leadId || "__none__"} onValueChange={handleSelectLead} disabled={Boolean(initialLead)}>
                <SelectTrigger id="proposal-lead">
                  <SelectValue placeholder="Sem lead vinculado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sem lead vinculado</SelectItem>
                  {leads.map((lead) => (
                    <SelectItem key={lead.id} value={lead.id}>
                      {lead.name} {lead.phone ? `(${lead.phone})` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="proposal-recipients">Para quem é (separe múltiplos nomes por vírgula)</Label>
              <Input
                id="proposal-recipients"
                placeholder="Ex: Gabriel Mendes, Bruno Munaro"
                value={recipientsText}
                onChange={(e) => setRecipientsText(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="proposal-title">Título interno da proposta (opcional)</Label>
              <Input
                id="proposal-title"
                placeholder="Ex: Proposta Assessoria PME · Q4"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <Separator />

            <div className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <Label>Produto relacionado</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={productMode === "existing" ? "default" : "outline"}
                    onClick={() => setProductMode("existing")}
                  >
                    Produto existente
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={productMode === "new" ? "default" : "outline"}
                    onClick={() => setProductMode("new")}
                  >
                    <Plus className="mr-1 size-3.5" />
                    Criar novo produto
                  </Button>
                </div>
              </div>

              {productMode === "existing" ? (
                <Select value={productId} onValueChange={setProductId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o produto da proposta" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((product) => (
                      <SelectItem key={product.id} value={product.id}>
                        {product.name} ({product.type === "PLAN" ? "Plano" : "Add-on"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="grid gap-3 rounded-lg border p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="grid gap-1.5">
                      <Label htmlFor="new-product-name">Nome do novo produto</Label>
                      <Input
                        id="new-product-name"
                        placeholder="Ex: Assessoria Comercial + SDR"
                        value={newProductName}
                        onChange={(e) => setNewProductName(e.target.value)}
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor="new-product-type">Tipo</Label>
                      <Select
                        value={newProductType}
                        onValueChange={(value) => setNewProductType(value as "PLAN" | "ADDON")}
                      >
                        <SelectTrigger id="new-product-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADDON">Add-on / Serviço</SelectItem>
                          <SelectItem value="PLAN">Plano</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="new-product-desc">Descrição (opcional)</Label>
                    <Input
                      id="new-product-desc"
                      placeholder="Resumo do produto para o catálogo"
                      value={newProductDescription}
                      onChange={(e) => setNewProductDescription(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {!isLoadingOptions && step === 2 ? (
          <div className="grid gap-4 py-2">
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <span>Incluso por padrão em toda proposta</span>
              <Badge variant="secondary">Acesso ao Corretor Studio</Badge>
            </div>

            <div className="grid gap-3">
              <div className="flex items-center justify-between">
                <Label>O que vai ser ofertado (entregáveis)</Label>
                <Button type="button" variant="outline" size="sm" onClick={addDeliverable}>
                  <Plus className="mr-1 size-3.5" />
                  Adicionar item
                </Button>
              </div>

              {deliverables.map((row, index) => (
                <div key={index} className="grid gap-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Item {index + 1}</span>
                    {deliverables.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeDeliverable(index)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Título (ex: E-mail marketing)"
                      value={row.title}
                      onChange={(e) => updateDeliverable(index, { title: e.target.value })}
                    />
                    <Input
                      placeholder="Volume (ex: 2 mil e-mails por dia)"
                      value={row.volume}
                      onChange={(e) => updateDeliverable(index, { volume: e.target.value })}
                    />
                  </div>
                  <Input
                    placeholder="Descrição da entrega"
                    value={row.description}
                    onChange={(e) => updateDeliverable(index, { description: e.target.value })}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Estimativa (ex: 2 a 4 leads por dia útil)"
                      value={row.estimate}
                      onChange={(e) => updateDeliverable(index, { estimate: e.target.value })}
                    />
                    <Input
                      placeholder="Valor do item no período (R$)"
                      value={row.amountReais}
                      onChange={(e) => updateDeliverable(index, { amountReais: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="grid gap-1.5">
                <Label htmlFor="proposal-term">Prazo do plano (meses)</Label>
                <Input
                  id="proposal-term"
                  type="number"
                  min={1}
                  value={termMonths}
                  onChange={(e) => setTermMonths(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="proposal-installments">
                  Parcelas no cartão {productInstallmentLimit !== null ? `(máx. ${productInstallmentLimit}x)` : ""}
                </Label>
                <Input
                  id="proposal-installments"
                  type="number"
                  min={1}
                  max={productInstallmentLimit ?? 24}
                  disabled={productInstallmentLimit === 1}
                  value={maxInstallments}
                  onChange={(e) => {
                    const next = Math.max(1, Number.parseInt(e.target.value, 10) || 1)
                    const capped = productInstallmentLimit !== null ? Math.min(next, productInstallmentLimit) : next
                    setMaxInstallments(String(capped))
                  }}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="proposal-total">
                  Custo total (R$) {deliverablesSumCents > 0 ? `· Soma: ${formatCents(deliverablesSumCents)}` : ""}
                </Label>
                <Input
                  id="proposal-total"
                  placeholder={deliverablesSumCents > 0 ? formatCents(deliverablesSumCents) : "Ex: 9600"}
                  value={totalOverrideReais}
                  onChange={(e) => setTotalOverrideReais(e.target.value)}
                />
              </div>
            </div>
          </div>
        ) : null}

        {!isLoadingOptions && step === 3 ? (
          <div className="grid gap-4 py-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="proposal-validity">Prazo de validade (dias)</Label>
                <Input
                  id="proposal-validity"
                  type="number"
                  min={1}
                  max={365}
                  value={validityDays}
                  onChange={(e) => setValidityDays(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Padrão de 7 dias com contador regressivo na landing page.
                </p>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="proposal-wa-phone">WhatsApp do CTA da landing</Label>
                <Input
                  id="proposal-wa-phone"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="proposal-wa-msg">Mensagem pré-preenchida no WhatsApp (opcional)</Label>
              <Textarea
                id="proposal-wa-msg"
                rows={3}
                placeholder={`Olá! Quero fazer parte do Corretor Studio. Vim pela proposta de ${recipientsText || "minha corretora"}.`}
                value={whatsappMessage}
                onChange={(e) => setWhatsappMessage(e.target.value)}
              />
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 text-sm">
              <p className="font-medium">Resumo antes de gerar</p>
              <p className="mt-1 text-muted-foreground">
                Destinatários: <strong className="text-foreground">{recipientsText}</strong> · Total:{" "}
                <strong className="text-foreground">{formatCents(effectiveTotalCents)}</strong> · Validade:{" "}
                <strong className="text-foreground">{validityDays || 7} dias</strong>
              </p>
            </div>
          </div>
        ) : null}

        {step === 4 && createdProposal ? (
          <div className="grid gap-4 py-2">
            <div className="grid gap-2 rounded-lg border p-4">
              <Label>Link privado da proposta</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={createdProposal.shareUrl} />
                <Button type="button" variant="outline" onClick={() => void handleCopyLink()}>
                  {copied ? <Check className="mr-1 size-4" /> : <Copy className="mr-1 size-4" />}
                  {copied ? "Copiado" : "Copiar"}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void handleSendWhatsApp()}>
                <MessageCircle className="mr-1.5 size-4" />
                Enviar por WhatsApp para o lead
              </Button>
              <Button type="button" variant="outline" asChild>
                <a href={createdProposal.shareUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-1.5 size-4" />
                  Abrir landing page
                </a>
              </Button>
            </div>
          </div>
        ) : null}

        <DialogFooter className="gap-2">
          {step < 4 ? (
            <>
              {step > 1 ? (
                <Button type="button" variant="outline" onClick={() => setStep((s) => (s - 1) as WizardStep)}>
                  Voltar
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
              )}

              {step === 1 ? (
                <Button type="button" disabled={!canProceedStep1()} onClick={() => setStep(2)}>
                  Próximo
                </Button>
              ) : null}

              {step === 2 ? (
                <Button type="button" disabled={!canProceedStep2()} onClick={() => setStep(3)}>
                  Próximo
                </Button>
              ) : null}

              {step === 3 ? (
                <Button type="button" disabled={isSubmitting} onClick={() => void handleSubmit()}>
                  {isSubmitting ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null}
                  Gerar proposta
                </Button>
              ) : null}
            </>
          ) : (
            <Button type="button" onClick={() => onOpenChange(false)}>
              Concluir
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
