"use client";

import { useRef, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Check,
  Ellipsis,
  FileText,
  Mail,
  Save,
  Send,
  Undo2,
  X,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu";
import { Input } from "@/components/reui/input";
import { Label } from "@/components/reui/label";
import { Skeleton } from "@/components/reui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/reui/textarea";
import { toast } from "@/components/smoothui/toast";
import { useTemplateEditorContext } from "../context/TemplateEditorContext";
import { useStudioEmailRuntime } from "@/lib/email/use-studio-email-runtime";
import { EmailEditorStudio, type EmailEditorStudioRef } from "../components/EmailEditorStudio";
import type { EditorSidebar } from "../components/EditorSidebar";
import { TemplateTestDialog } from "../components/TemplateTestDialog";
import { usePageBreadcrumb } from "@/app/context/PageBreadcrumbContext";

function StatusBadge({ approvalStatus, status }: { approvalStatus: string | undefined; status: string | undefined }) {
  if (approvalStatus === "approved" && status !== "published") {
    return (
      <Badge variant="outline" className="gap-1 border-semantic-success/30 bg-semantic-success/10 text-semantic-success">
        <Check className="size-3" />
        Template aprovado e pronto para publicar
      </Badge>
    );
  }
  if (status === "published") {
    return (
      <Badge variant="outline" className="gap-1 border-semantic-success/30 bg-semantic-success/10 text-semantic-success">
        <Send className="size-3" />
        Publicado
      </Badge>
    );
  }
  if (approvalStatus === "pending_approval") {
    return (
      <Badge variant="outline" className="gap-1 border-warning/30 bg-warning/10 text-warning">
        <FileText className="size-3" />
        Aguardando aprovação
      </Badge>
    );
  }
  if (approvalStatus === "rejected") {
    return (
      <Badge variant="outline" className="gap-1 border-destructive/30 bg-destructive/10 text-destructive">
        <X className="size-3" />
        Recusado
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="gap-1 text-muted-foreground">
      <FileText className="size-3" />
      Rascunho
    </Badge>
  );
}

export function EditorContainer({
  SidebarComponent,
}: {
  SidebarComponent?: typeof EditorSidebar
}) {
  const params = useParams<{ supabaseId: string; id: string }>();
  const {
    draft,
    template,
    error,
    loading,
    saving,
    templateApprovalRequired,
    activeRole,
    updateDraft,
    unpublishTemplate,
    submitForApproval,
    approveTemplate,
    rejectTemplate,
    sendTestTemplate,
  } = useTemplateEditorContext();
  const { readOnly } = useStudioEmailRuntime();

  const isPublished = template?.status === "published";
  const isPending = template?.approvalStatus === "pending_approval";
  const isApproved = template?.approvalStatus === "approved";
  const isRejected = template?.approvalStatus === "rejected";
  const isManager = activeRole === "manager";

  const editorRef = useRef<EmailEditorStudioRef>(null);
  const { setOverride } = usePageBreadcrumb();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [testOpen, setTestOpen] = useState(false);
  const [testHtml, setTestHtml] = useState("");

  useEffect(() => {
    if (loading) return;
    const label = !template ? "Novo template" : draft.name || "Novo template";
    setOverride({ label });
    return () => setOverride(null);
  }, [loading, template, draft.name, setOverride]);

  const handleConfirmReject = async () => {
    if (!reviewNote.trim()) return;
    await rejectTemplate(reviewNote.trim());
    setRejectOpen(false);
    setReviewNote("");
  };

  const handleOpenTestDialog = async () => {
    try {
      const snapshot = await editorRef.current?.getCurrentSnapshot();
      if (!snapshot?.html?.trim()) {
        toast.error("Não foi possível capturar o HTML atual do template.");
        return;
      }

      setTestHtml(snapshot.html);
      setTestOpen(true);
    } catch (error) {
      console.error("[EditorContainer][handleOpenTestDialog]", error);
      toast.error("Erro ao preparar o teste de envio.");
    }
  };

  if (loading) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col gap-4 bg-background p-6">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-10 w-full max-w-3xl" />
        <Skeleton className="h-32 w-full max-w-3xl" />
        <Skeleton className="min-h-0 flex-1 w-full" />
      </div>
    );
  }

  const showSubmitButton =
    !readOnly && templateApprovalRequired && !isPublished && !isPending && (isApproved || isRejected);
  const showApproveReject = !readOnly && isManager && isPending;
  const showPublish =
    !readOnly &&
    !isPublished &&
    isApproved &&
    !isPending &&
    (!templateApprovalRequired || Boolean(template?.approvedAt));
  const pendingVariableReviewCount = draft.variables.filter((variable) => variable.reviewStatus === "pending").length;
  const hasPendingVariableReview = pendingVariableReviewCount > 0;

  return (
    <>
      <div className="flex h-full max-h-full min-h-0 flex-1 flex-col gap-4 overflow-hidden bg-background p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold">Editor de template</h1>
              {template ? (
                <StatusBadge approvalStatus={template.approvalStatus} status={template.status} />
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Configure os metadados e o conteúdo visual do e-mail. Apenas templates publicados podem ser usados em campanhas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!readOnly ? (
            <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={saving}
                  aria-label="Mais ações"
                >
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => void handleOpenTestDialog()} disabled={saving}>
                  <Mail data-icon="inline-start" />
                  Testar envio
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              type="button"
              variant="outline"
              onClick={() => void editorRef.current?.publish()}
              disabled={saving}
            >
              {saving ? <Spinner data-icon="inline-start" /> : <Save data-icon="inline-start" />}
              Salvar rascunho
            </Button>
            {isPublished ? (
              <Button type="button" variant="outline" onClick={() => void unpublishTemplate()} disabled={saving}>
                <Undo2 data-icon="inline-start" />
                Despublicar
              </Button>
            ) : showApproveReject ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={saving}
                  onClick={() => setRejectOpen(true)}
                >
                  <X data-icon="inline-start" />
                  Recusar
                </Button>
                <Button
                  type="button"
                  className="bg-semantic-success text-white hover:bg-semantic-success/90"
                  disabled={saving}
                  onClick={() => void approveTemplate()}
                >
                  {saving ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                  Aprovar template
                </Button>
              </>
            ) : showPublish ? (
              <Button onClick={() => void editorRef.current?.saveAndPublish()} disabled={saving || hasPendingVariableReview}>
                {saving ? <Spinner data-icon="inline-start" /> : <Send data-icon="inline-start" />}
                {saving ? "Publicando..." : "Publicar"}
              </Button>
            ) : showSubmitButton ? (
              <Button
                type="button"
                variant="outline"
                disabled={saving || hasPendingVariableReview}
                onClick={() => void submitForApproval()}
              >
                {saving ? <Spinner data-icon="inline-start" /> : <ArrowRight data-icon="inline-start" />}
                {isRejected ? "Reenviar para aprovação" : "Enviar para aprovação"}
              </Button>
            ) : null}
            </>
            ) : (
              <p className="text-sm text-muted-foreground">Modo somente leitura</p>
            )}
          </div>
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Erro no template</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {hasPendingVariableReview ? (
          <Alert>
            <AlertCircle />
            <AlertTitle>Variáveis pendentes de revisão</AlertTitle>
            <AlertDescription>
              Revise {pendingVariableReviewCount} variável(is) no painel lateral antes de enviar para aprovação ou publicar.
            </AlertDescription>
          </Alert>
        ) : null}
        {template?.approvalStatus === "rejected" && template.reviewNote ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Template recusado</AlertTitle>
            <AlertDescription>{template.reviewNote}</AlertDescription>
          </Alert>
        ) : null}
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Input
            value={draft.name}
            onChange={(event) => updateDraft({ name: event.target.value })}
            placeholder="Nome do template"
            aria-label="Nome do template"
          />
          <Input
            value={draft.subject}
            onChange={(event) => updateDraft({ subject: event.target.value })}
            placeholder="Assunto do e-mail"
            aria-label="Assunto do e-mail"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <EmailEditorStudio ref={editorRef} SidebarComponent={SidebarComponent} />
        </div>
      </div>

      <Dialog open={rejectOpen} onOpenChange={(open) => { setRejectOpen(open); if (!open) setReviewNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar template</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="editor-review-note">Motivo da recusa <span className="text-primary">*</span></Label>
            <Textarea
              id="editor-review-note"
              placeholder="Descreva o que precisa ser ajustado..."
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              maxLength={500}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setRejectOpen(false)}>Cancelar</Button>
            <Button
              type="button"
              variant="destructive"
              disabled={!reviewNote.trim() || saving}
              onClick={() => void handleConfirmReject()}
            >
              {saving ? <Spinner data-icon="inline-start" /> : null}
              Confirmar recusa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TemplateTestDialog
        open={testOpen}
        onOpenChange={setTestOpen}
        supabaseId={typeof params.supabaseId === "string" ? params.supabaseId : ""}
        templateId={typeof params.id === "string" ? params.id : template?.id ?? ""}
        subject={draft.subject}
        html={testHtml}
        variables={draft.variables}
        sending={saving}
        onSend={sendTestTemplate}
      />
    </>
  );
}
