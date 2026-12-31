"use client";

import { useParams } from "next/navigation";
import { MessageCircle } from "lucide-react";
import ButtonCopy from "@/components/smoothui/button-copy";
import { Button } from "@/components/reui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/reui/dialog";
import { Input } from "@/components/reui/input";
import { toast } from "@/components/smoothui/toast";
import { resolveWhatsAppDestinationUrl } from "@/lib/whatsapp-studio/share-link";

/** Depois de criar o lead: o link que o cliente abre, para copiar ou mandar no WhatsApp. */
export function QuoteLinkDialog({
  open,
  onOpenChange,
  link,
  clientName,
  clientPhone,
  clientPhoneCountry,
  useWhatsAppStudio = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  link: string | null;
  clientName: string;
  clientPhone: string;
  clientPhoneCountry: string;
  useWhatsAppStudio?: boolean;
}) {
  const params = useParams<{ supabaseId?: string }>();
  const firstName = clientName.trim().split(/\s+/)[0] ?? "";
  const message = `Olá, ${firstName}! Segue o diagnóstico do seu plano de saúde: ${link ?? ""}`;
  const destination = resolveWhatsAppDestinationUrl({
    useWhatsAppStudio,
    supabaseId: params?.supabaseId,
    phone: clientPhone,
    phoneCountry: clientPhoneCountry,
    message,
  });

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cotação pronta</DialogTitle>
          <DialogDescription>
            Os dados do cliente e a cotação já estão no CRM. Este é o link que o cliente abre: ele mostra o diagnóstico sem telefone, e-mail e CNPJ.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <Input readOnly value={link ?? ""} aria-label="Link do cliente" className="font-mono text-xs" onFocus={(event) => event.target.select()} />
          <ButtonCopy disabled={!link} onCopy={copy} className="min-h-11 min-w-11" />
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button asChild className="min-h-11">
            {/* Sempre em nova aba: o formulário roda embutido no discador e sairia do lugar. */}
            <a href={destination.href} target="_blank" rel="noopener noreferrer">
              <MessageCircle data-icon="inline-start" />
              Enviar no WhatsApp
            </a>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
