"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { ArrowRight, Loader2, Plus, Trash2, UploadCloud } from 'lucide-react';
import { toastUserError } from '@/lib/ui/to-user-toast-message';
import { Button } from '@/components/reui/button';
import { AvatarFallback, AvatarImage, Avatar } from '@/components/ui/avatar';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/reui/dialog';
import { Input } from '@/components/reui/input';
import { BrazilianPhoneInput } from '@/components/forms/fields/BrazilianPhoneInput';
import { Label } from '@/components/reui/label';
import { RadioGroup, RadioGroupItem } from '@/components/reui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/reui/select';
import { Separator } from '@/components/reui/separator';
import { Textarea } from '@/components/reui/textarea';
import { cn } from '@/lib/utils';
import {
  formatDocumentInput,
  formatRgCpfInput,
  maskPhone,
  normalizeLeadPhoneDigits,
  sanitizeDocumentDigits,
  sanitizeRgCpfDigits,
} from '@/lib/masks';
import { useTeamContext } from '@/app/context/TeamContext';
import { useTeamClosers } from '@/hooks/useTeamMembersByFunction';
import { useHealthPlans } from '@/hooks/useHealthPlans';
import type { ContractType, CreateCarteiraIdentityStepPayload } from '../context/CarteiraTypes';
import { useCarteiraContext } from '../context/CarteiraContext';
import { API_CLIENT_BASE } from '@/lib/route-map';

const PARENTESCO_OPTIONS = [
  { value: 'pai',      label: 'Pai' },
  { value: 'mae',      label: 'Mãe' },
  { value: 'filho',    label: 'Filho(a)' },
  { value: 'conjuge',  label: 'Cônjuge' },
  { value: 'sobrinho', label: 'Sobrinho(a)' },
  { value: 'neto',     label: 'Neto(a)' },
  { value: 'avo',      label: 'Avô/Avó' },
  { value: 'tio',      label: 'Tio(a)' },
  { value: 'irmao',    label: 'Irmão/Irmã' },
];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FlowStep = 'identity' | 'contract';
type StepState = 'active' | 'done' | 'pending';

function parseCurrencyInput(value: string): number {
  const clean = value.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function HealthPlanOption({
  name,
  iconUrl,
  isDefault,
}: {
  name: string;
  iconUrl?: string | null;
  isDefault?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      {iconUrl ? (
        <img src={iconUrl} alt="" className="size-4 rounded-sm object-cover" />
      ) : (
        <span className="size-4 rounded-sm bg-muted" aria-hidden="true" />
      )}
      <span>{name}</span>
      {isDefault ? <span className="text-xs text-muted-foreground">(Padrão)</span> : null}
    </div>
  );
}

function CloserOption({ name, avatarImageUrl }: { name: string; avatarImageUrl?: string | null }) {
  return (
    <div className="flex items-center gap-2">
      <Avatar className="size-5">
        <AvatarImage src={avatarImageUrl || undefined} alt="" />
        <AvatarFallback className="text-[10px]">{getInitials(name)}</AvatarFallback>
      </Avatar>
      <span>{name}</span>
    </div>
  );
}

function StepItem({ index, label, state }: { index: number; label: string; state: StepState }) {
  return (
    <div
      className={cn(
        'flex-1 pb-3 text-center text-sm font-semibold border-b-2',
        state === 'active'  && 'border-primary text-primary',
        state === 'done'    && 'border-[var(--semantic-success)] text-[var(--semantic-success)]',
        state === 'pending' && 'border-transparent text-muted-foreground',
      )}
    >
      {state === 'done' ? '✓ ' : ''}{index} · {label}
    </div>
  );
}

interface DependentEntry {
  _key: string;
  name: string;
  birthDate: Date | undefined;
  parentesco: string;
  document: string;
}

interface AddDependentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (dep: Omit<DependentEntry, '_key'>) => void;
}

function AddDependentDialog({ open, onOpenChange, onAdd }: AddDependentDialogProps) {
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState<Date | undefined>(undefined);
  const [parentesco, setParentesco] = useState('');
  const [document, setDocument] = useState('');

  useEffect(() => {
    if (!open) {
      setName('');
      setBirthDate(undefined);
      setParentesco('');
      setDocument('');
    }
  }, [open]);

  const isValid = !!name.trim() && !!birthDate && !!parentesco;

  const handleAdd = () => {
    if (!isValid) return;
    onAdd({ name: name.trim(), birthDate, parentesco, document });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogTitle>Adicionar dependente</DialogTitle>
        <DialogDescription className="sr-only">Preencha os dados do dependente</DialogDescription>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Nome *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome completo" />
          </div>
          <DateTimePicker
            date={birthDate}
            onDateChange={setBirthDate}
            label="Data de Nascimento *"
            showTime={false}
            disablePastDates={false}
            fromYear={1920}
            toYear={new Date().getFullYear()}
          />
          <div className="flex flex-col gap-1.5">
            <Label>Parentesco *</Label>
            <Select value={parentesco} onValueChange={setParentesco}>
              <SelectTrigger><SelectValue placeholder="Selecionar" /></SelectTrigger>
              <SelectContent>
                {PARENTESCO_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Documento (CPF/RG)</Label>
            <Input
              value={formatRgCpfInput(document)}
              onChange={(e) => setDocument(sanitizeRgCpfDigits(e.target.value))}
              placeholder="Opcional"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button type="button" disabled={!isValid} onClick={handleAdd}>Adicionar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const emptyIdentity: CreateCarteiraIdentityStepPayload = {
  name: '',
  email: '',
  phone: '',
  cnpj: '',
  source: 'manual',
};

interface ContractForm {
  contractType: ContractType;
  amount: string;
  startDateAt: Date | undefined;
  finalizedDateAt: Date | undefined;
  closerId: string;
  operadora: string;
  productName: string;
  notes: string;
  contractFile?: File;
  holderName: string;
  holderBirthDate: Date | undefined;
  holderDocument: string;
  holderRazaoSocial: string;
  holderCnpj: string;
  dependents: DependentEntry[];
}

const emptyContract: ContractForm = {
  contractType: 'individual',
  amount: '',
  startDateAt: undefined,
  finalizedDateAt: undefined,
  closerId: '',
  operadora: '',
  productName: '',
  notes: '',
  contractFile: undefined,
  holderName: '',
  holderBirthDate: undefined,
  holderDocument: '',
  holderRazaoSocial: '',
  holderCnpj: '',
  dependents: [],
};

interface AddPortfolioClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddPortfolioClientDialog({ open, onOpenChange }: AddPortfolioClientDialogProps) {
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const { activeTeamId } = useTeamContext();
  const { createEntry, updateEntryDetail } = useCarteiraContext();
  const { members: closers } = useTeamClosers(supabaseId, activeTeamId);
  const { healthPlans } = useHealthPlans(supabaseId, activeTeamId);

  const [step, setStep] = useState<FlowStep>('identity');
  const [identity, setIdentity] = useState<CreateCarteiraIdentityStepPayload>(emptyIdentity);
  const [contract, setContract] = useState<ContractForm>(emptyContract);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDependentOpen, setIsDependentOpen] = useState(false);
  const [isLookingUpRazaoSocial, setIsLookingUpRazaoSocial] = useState(false);
  const cnpjLookupSequenceRef = useRef(0);
  const [isLookingUpIdentityCnpj, setIsLookingUpIdentityCnpj] = useState(false);
  const [identityCompany, setIdentityCompany] = useState<{ razaoSocial: string; nomeFantasia: string | null } | null>(null);
  const identityCnpjLookupSequenceRef = useRef(0);
  const contractFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setStep('identity');
      setIdentity(emptyIdentity);
      setContract(emptyContract);
      setIsSubmitting(false);
      setIdentityCompany(null);
      setIsLookingUpIdentityCnpj(false);
    }
  }, [open]);

  const closeFlow = () => onOpenChange(false);

  const identityValidation = useMemo(() => {
    const trimmedName = identity.name.trim();
    const trimmedEmail = identity.email.trim();
    const phoneDigits = normalizeLeadPhoneDigits(identity.phone);

    return {
      hasName: trimmedName.length > 0,
      hasEmail: trimmedEmail.length > 0 && EMAIL_REGEX.test(trimmedEmail),
      hasPhone: phoneDigits.length === 10 || phoneDigits.length === 11,
    };
  }, [identity.email, identity.name, identity.phone]);

  const isIdentityValid = identityValidation.hasName && identityValidation.hasEmail && identityValidation.hasPhone;

  const isCorporate = contract.contractType === 'corporate';
  const selectedCloser = closers.find((closer) => closer.id === contract.closerId);
  const selectedHealthPlan = healthPlans.find((healthPlan) => healthPlan.name === contract.operadora);

  const isContractValid = useMemo(() => {
    const amount = parseCurrencyInput(contract.amount);
    const holderDocOk = isCorporate
      ? !!contract.holderRazaoSocial.trim() && !!sanitizeDocumentDigits(contract.holderCnpj)
      : !!sanitizeRgCpfDigits(contract.holderDocument);
    return (
      amount > 0 &&
      !!contract.closerId &&
      !!contract.operadora &&
      !!contract.startDateAt &&
      !!contract.finalizedDateAt &&
      contract.finalizedDateAt >= contract.startDateAt &&
      !!contract.holderName.trim() &&
      !!contract.holderBirthDate &&
      holderDocOk
    );
  }, [contract, isCorporate]);

  const patch = <K extends keyof ContractForm>(key: K, value: ContractForm[K]) => {
    setContract((prev) => ({ ...prev, [key]: value }));
  };

  const handleHolderCnpjChange = (value: string) => {
    cnpjLookupSequenceRef.current += 1;
    setIsLookingUpRazaoSocial(false);
    patch('holderCnpj', sanitizeDocumentDigits(value));
    patch('holderRazaoSocial', '');
  };

  const fetchCnpjCompany = async (cnpj: string): Promise<{ razaoSocial: string; nomeFantasia: string | null } | null> => {
    try {
      const response = await fetch(`${API_CLIENT_BASE}/portfolio/cnpj-lookup?cnpj=${cnpj}`, {
        headers: {
          'x-supabase-user-id': supabaseId,
          'x-team-id': activeTeamId ?? '',
        },
      });
      const result = await response.json().catch(() => null);
      const razaoSocial = result?.result?.razaoSocial;
      if (!response.ok || !razaoSocial) return null;
      return { razaoSocial, nomeFantasia: result?.result?.nomeFantasia ?? null };
    } catch {
      // A consulta indisponível não impede o preenchimento manual.
      return null;
    }
  };

  const handleHolderCnpjBlur = async () => {
    const cnpj = sanitizeDocumentDigits(contract.holderCnpj);
    if (cnpj.length !== 14 || contract.holderRazaoSocial.trim()) return;

    const requestSequence = ++cnpjLookupSequenceRef.current;
    setIsLookingUpRazaoSocial(true);
    const company = await fetchCnpjCompany(cnpj);
    if (requestSequence === cnpjLookupSequenceRef.current) {
      if (company) patch('holderRazaoSocial', company.razaoSocial);
      setIsLookingUpRazaoSocial(false);
    }
  };

  const handleIdentityCnpjBlur = async () => {
    const cnpj = sanitizeDocumentDigits(identity.cnpj ?? '');
    if (cnpj.length !== 14) return;

    const requestSequence = ++identityCnpjLookupSequenceRef.current;
    setIsLookingUpIdentityCnpj(true);
    const company = await fetchCnpjCompany(cnpj);
    if (requestSequence !== identityCnpjLookupSequenceRef.current) return;

    if (company) {
      setIdentityCompany(company);
      // Nome do cliente só é preenchido se ainda estiver vazio: nunca sobrescreve o que a pessoa digitou.
      setIdentity((prev) => ({ ...prev, name: prev.name.trim() ? prev.name : company.nomeFantasia ?? company.razaoSocial }));
      setContract((prev) => ({
        ...prev,
        holderCnpj: prev.holderCnpj || cnpj,
        holderRazaoSocial: prev.holderRazaoSocial || company.razaoSocial,
      }));
    }
    setIsLookingUpIdentityCnpj(false);
  };

  const addDependent = (dep: Omit<DependentEntry, '_key'>) => {
    setContract((prev) => ({
      ...prev,
      dependents: [...prev.dependents, { ...dep, _key: crypto.randomUUID() }],
    }));
  };

  const removeDependent = (key: string) => {
    setContract((prev) => ({
      ...prev,
      dependents: prev.dependents.filter((d) => d._key !== key),
    }));
  };

  const handleContractFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toastUserError(new Error('O arquivo deve ter no máximo 10MB.'));
      return;
    }
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowedTypes.includes(file.type)) {
      toastUserError(new Error('Formato não permitido. Use PDF, imagem ou Word.'));
      return;
    }
    patch('contractFile', file);
  };

  const handleSubmit = async () => {
    if (!isContractValid || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const created = await createEntry({
        name: identity.name.trim(),
        email: identity.email.trim(),
        phone: normalizeLeadPhoneDigits(identity.phone),
        cnpj: sanitizeDocumentDigits(identity.cnpj || '') || undefined,
        source: identity.source,
        contractType: contract.contractType,
        amount: parseCurrencyInput(contract.amount),
        startDateAt: contract.startDateAt!.toISOString(),
        finalizedDateAt: contract.finalizedDateAt!.toISOString(),
        contractDueDate: undefined,
        closerId: contract.closerId,
        operadora: contract.operadora,
        productName: contract.productName.trim() || undefined,
        soldPlan: undefined,
        notes: contract.notes.trim() || undefined,
        holder: {
          name: contract.holderName.trim(),
          razaoSocial: isCorporate ? contract.holderRazaoSocial.trim() || undefined : undefined,
          birthDate: contract.holderBirthDate!.toISOString(),
          document: sanitizeRgCpfDigits(contract.holderDocument),
          cnpj: sanitizeDocumentDigits(contract.holderCnpj) || undefined,
        },
        dependents: contract.dependents.map((d) => ({
          name: d.name,
          birthDate: d.birthDate!.toISOString(),
          parentesco: d.parentesco,
          document: d.document ? sanitizeRgCpfDigits(d.document) : null,
        })),
      });

      if (contract.contractFile) {
        const formData = new FormData();
        formData.append('file', contract.contractFile);
        const uploadResponse = await fetch(`${API_CLIENT_BASE}/leads/${created.leadId}/attachments`, {
          method: 'POST',
          headers: {
            'x-supabase-user-id': supabaseId,
            'x-team-id': activeTeamId ?? '',
          },
          body: formData,
        });
        const uploadResult = await uploadResponse.json().catch(() => null);
        if (!uploadResponse.ok || !uploadResult?.isValid) {
          throw new Error(uploadResult?.errorMessages?.[0] ?? 'Erro ao fazer upload do contrato');
        }
        await updateEntryDetail(created.leadId, {
          contractFileUrl: uploadResult.result?.fileUrl ?? null,
          contractStoragePath: uploadResult.result?.storagePath ?? null,
        });
      }
      closeFlow();
    } catch (error) {
      toastUserError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={closeFlow}>
        <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-xl">
          <DialogTitle className="sr-only">Adicionar cliente na carteira</DialogTitle>
          <DialogDescription className="sr-only">
            Preencha os dados do cliente e do contrato em duas etapas.
          </DialogDescription>

          {/* Step bar */}
          <div className="flex -mx-6 border-b px-6 pb-0">
            <StepItem
              index={1}
              label="Dados do cliente"
              state={step === 'identity' ? 'active' : 'done'}
            />
            <StepItem
              index={2}
              label="Contrato e titular"
              state={step === 'contract' ? 'active' : 'pending'}
            />
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto py-4">
            {step === 'identity' ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label>Origem do cliente *</Label>
                  <RadioGroup
                    value={identity.source}
                    onValueChange={(value) =>
                      setIdentity((prev) => ({ ...prev, source: value as 'manual' | 'brokerage_transfer' }))
                    }
                    className="flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id="add-source-manual" value="manual" />
                      <Label htmlFor="add-source-manual">Manual</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem id="add-source-transfer" value="brokerage_transfer" />
                      <Label htmlFor="add-source-transfer">Transferência de corretagem</Label>
                    </div>
                  </RadioGroup>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="add-name">Nome *</Label>
                  <Input
                    id="add-name"
                    value={identity.name}
                    onChange={(e) => setIdentity((prev) => ({ ...prev, name: e.target.value }))}
                  />
                  {identity.name.length > 0 && !identityValidation.hasName && (
                    <p className="text-xs text-destructive">Informe o nome do cliente.</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="add-email">E-mail *</Label>
                    <Input
                      id="add-email"
                      type="email"
                      value={identity.email}
                      onChange={(e) => setIdentity((prev) => ({ ...prev, email: e.target.value }))}
                    />
                    {identity.email.length > 0 && !identityValidation.hasEmail && (
                      <p className="text-xs text-destructive">Informe um e-mail válido.</p>
                    )}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="add-phone">Telefone *</Label>
                    <BrazilianPhoneInput
                      id="add-phone"
                      value={identity.phone}
                      onChange={(digits) => setIdentity((prev) => ({ ...prev, phone: maskPhone(digits) }))}
                    />
                    {identity.phone.length > 0 && !identityValidation.hasPhone && (
                      <p className="text-xs text-destructive">Informe um telefone com DDD.</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="add-cnpj">CNPJ do cliente</Label>
                  <Input
                    id="add-cnpj"
                    value={identity.cnpj ?? ''}
                    onChange={(e) => {
                      identityCnpjLookupSequenceRef.current += 1;
                      setIsLookingUpIdentityCnpj(false);
                      setIdentityCompany(null);
                      setIdentity((prev) => ({ ...prev, cnpj: formatDocumentInput(e.target.value) }));
                    }}
                    onBlur={handleIdentityCnpjBlur}
                    aria-busy={isLookingUpIdentityCnpj}
                  />
                  {isLookingUpIdentityCnpj ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" /> Consultando CNPJ...
                    </p>
                  ) : identityCompany ? (
                    <p className="text-xs text-muted-foreground">
                      Razão social: <span className="font-medium text-foreground">{identityCompany.razaoSocial}</span>
                      {identityCompany.nomeFantasia ? (
                        <>
                          {' '}· Nome fantasia: <span className="font-medium text-foreground">{identityCompany.nomeFantasia}</span>
                        </>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {/* Tipo de Contrato */}
                <section className="flex flex-col gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tipo de contrato</p>
                  <RadioGroup
                    value={contract.contractType}
                    onValueChange={(v) => patch('contractType', v as ContractType)}
                    className="flex flex-col gap-2"
                  >
                    {([
                      { value: 'individual', title: 'PF', description: 'Pessoa Física' },
                      { value: 'corporate',  title: 'Empresarial', description: 'Pessoa Jurídica' },
                      { value: 'adhesion',   title: 'Adesão', description: 'Pessoa Física por Profissão' },
                    ] as const).map((opt) => (
                      <div key={opt.value} className="flex items-center gap-2">
                        <RadioGroupItem id={`add-ct-${opt.value}`} value={opt.value} />
                        <Label htmlFor={`add-ct-${opt.value}`} className="cursor-pointer">
                          <span className="font-medium">{opt.title}</span>
                          <span className="ml-1.5 text-xs text-muted-foreground">{opt.description}</span>
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </section>

                <Separator />

                {/* Contrato */}
                <section className="flex flex-col gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Contrato</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>Valor (R$) *</Label>
                      <Input
                        value={contract.amount}
                        onChange={(e) => patch('amount', e.target.value)}
                        placeholder="0,00"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Closer *</Label>
                      <Select value={contract.closerId} onValueChange={(v) => patch('closerId', v)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar">
                            {selectedCloser ? (
                              <CloserOption name={selectedCloser.name} avatarImageUrl={selectedCloser.avatarImageUrl} />
                            ) : null}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {(closers ?? []).map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              <CloserOption name={c.name} avatarImageUrl={c.avatarImageUrl} />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Operadora *</Label>
                      <Select value={contract.operadora} onValueChange={(v) => patch('operadora', v)}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecionar">
                            {selectedHealthPlan ? (
                              <HealthPlanOption
                                name={selectedHealthPlan.name}
                                iconUrl={selectedHealthPlan.iconUrl}
                                isDefault={selectedHealthPlan.isDefault}
                              />
                            ) : null}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {(healthPlans ?? []).map((hp) => (
                            <SelectItem key={hp.id ?? hp.name} value={hp.name}>
                              <HealthPlanOption name={hp.name} iconUrl={hp.iconUrl} isDefault={hp.isDefault} />
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Produto</Label>
                      <Input
                        value={contract.productName}
                        onChange={(e) => patch('productName', e.target.value)}
                        placeholder="Nome do plano"
                      />
                    </div>
                    <DateTimePicker
                      date={contract.startDateAt}
                      onDateChange={(d) => patch('startDateAt', d)}
                      label="Data de início *"
                      showTime={false}
                      disablePastDates={false}
                    />
                    <DateTimePicker
                      date={contract.finalizedDateAt}
                      onDateChange={(d) => patch('finalizedDateAt', d)}
                      label="Data de finalização *"
                      showTime={false}
                      disablePastDates={false}
                    />
                    <div className="col-span-2 flex flex-col gap-1.5">
                      <Label>Contrato</Label>
                      <input
                        ref={contractFileInputRef}
                        type="file"
                        className="hidden"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                        onChange={handleContractFileChange}
                      />
                      {contract.contractFile ? (
                        <div className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">
                          <span className="flex-1 truncate">{contract.contractFile.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-destructive hover:text-destructive"
                            onClick={() => {
                              patch('contractFile', undefined);
                              if (contractFileInputRef.current) contractFileInputRef.current.value = '';
                            }}
                          >
                            Remover
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          className="justify-start gap-2 text-muted-foreground"
                          onClick={() => contractFileInputRef.current?.click()}
                          disabled={isSubmitting}
                        >
                          <UploadCloud className="size-4" data-icon="inline-start" />
                          Anexar contrato (PDF, imagem ou Word — máx. 10MB)
                        </Button>
                      )}
                    </div>

                    <div className="col-span-2 flex flex-col gap-1.5">
                      <Label>Observações</Label>
                      <Textarea
                        value={contract.notes}
                        onChange={(e) => patch('notes', e.target.value)}
                        rows={2}
                        className="resize-none text-sm"
                      />
                    </div>
                  </div>
                </section>

                <Separator />

                {/* Titular */}
                <section className="flex flex-col gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Titular</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2 flex flex-col gap-1.5">
                      <Label>Nome completo *</Label>
                      <Input
                        value={contract.holderName}
                        onChange={(e) => patch('holderName', e.target.value)}
                      />
                    </div>
                    <DateTimePicker
                      date={contract.holderBirthDate}
                      onDateChange={(d) => patch('holderBirthDate', d)}
                      label="Data de nascimento *"
                      showTime={false}
                      disablePastDates={false}
                      fromYear={1920}
                      toYear={new Date().getFullYear()}
                    />
                    {isCorporate ? (
                      <>
                        <div className="flex flex-col gap-1.5">
                          <Label>CNPJ *</Label>
                          <Input
                            value={formatDocumentInput(contract.holderCnpj)}
                            onChange={(e) => handleHolderCnpjChange(e.target.value)}
                            onBlur={handleHolderCnpjBlur}
                            placeholder="00.000.000/0000-00"
                          />
                        </div>
                        <div className="col-span-2 flex flex-col gap-1.5">
                          <Label>Razão Social *</Label>
                          <Input
                            value={contract.holderRazaoSocial}
                            onChange={(e) => patch('holderRazaoSocial', e.target.value)}
                            placeholder="Razão social da empresa"
                            aria-busy={isLookingUpRazaoSocial}
                          />
                          {isLookingUpRazaoSocial ? (
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Loader2 className="size-3 animate-spin" /> Consultando CNPJ...
                            </span>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        <Label>CPF *</Label>
                        <Input
                          value={formatRgCpfInput(contract.holderDocument)}
                          onChange={(e) => patch('holderDocument', sanitizeRgCpfDigits(e.target.value))}
                          placeholder="000.000.000-00"
                        />
                      </div>
                    )}
                  </div>
                </section>

                <Separator />

                {/* Dependentes */}
                <section className="flex flex-col gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dependentes</p>
                  {contract.dependents.length > 0 && (
                    <div className="flex flex-col gap-2">
                      {contract.dependents.map((dep) => (
                        <div key={dep._key} className="flex items-center justify-between rounded-md border px-3 py-2">
                          <div className="flex flex-col gap-0.5">
                            <p className="text-sm font-medium">{dep.name}</p>
                            <p className="text-xs text-muted-foreground capitalize">{dep.parentesco}</p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive hover:text-destructive"
                            onClick={() => removeDependent(dep._key)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed py-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted/50"
                    onClick={() => setIsDependentOpen(true)}
                  >
                    <Plus className="size-4" />
                    Adicionar dependente
                  </button>
                </section>
              </div>
            )}
          </div>

          {/* Footer */}
          <DialogFooter className="shrink-0 border-t pt-4">
            {step === 'identity' ? (
              <>
                <Button variant="outline" type="button" onClick={closeFlow}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  disabled={!isIdentityValid}
                  onClick={() => setStep('contract')}
                >
                  Próximo
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" type="button" onClick={() => setStep('identity')}>
                  Voltar
                </Button>
                <Button
                  type="button"
                  disabled={!isContractValid || isSubmitting}
                  onClick={handleSubmit}
                >
                  {isSubmitting ? 'Salvando...' : 'Fechar Contrato'}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AddDependentDialog
        open={isDependentOpen}
        onOpenChange={setIsDependentOpen}
        onAdd={addDependent}
      />
    </>
  );
}
