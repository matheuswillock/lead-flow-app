"use client";

import { useState, useCallback, useEffect, useRef, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/smoothui/toast";
import { SaveWithDraftButton } from "@/components/forms/SaveWithDraftButton";
import { CheckCircle2 } from "lucide-react";
import Image from "next/image";
import {
  publicLeadFormSchema,
  type PublicLeadFormData,
} from "@/lib/validations/publicLeadFormSchema";
import { buildLeadCustomFieldsSchema, validateLeadCustomFieldsPayload } from "@/lib/leadCustomFields/schema";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";
import { usePublicLeadFormContext } from "../context/PublicLeadFormContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs";
import { clearQuoteDraft, PublicQuoteProvider, usePublicQuote, type LeadFormBridge } from "../quote/context/PublicQuoteContext";
import type { SharedLeadFields } from "../quote/context/quoteSteps";
import { PublicQuoteContainer } from "../quote/container/PublicQuoteContainer";
import { LeadFormSkeleton } from "@/app/lead-form/components/LeadFormSkeleton";
import { SchedulingSection } from "./SchedulingSection";
import { PreScheduleSection } from "./PreScheduleSection";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/reui/form";
import { Button } from "@/components/reui/button";
import { Separator } from "@/components/reui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select";
import { AvatarFallback, AvatarImage, Avatar } from "@/components/reui/avatar";
import { getInitials } from "@/lib/initials";
import { normalizeLeadPhoneDigits, unmask } from "@/lib/masks";
import { parseCurrencyValue } from "@/lib/lead-form-utils";
import { useIsInView } from "@/hooks/use-is-in-view";
import { LeadAdditionalNotesField } from "@/components/forms/fields/LeadAdditionalNotesField";
import { LeadCustomFieldsSection } from "@/components/forms/fields/LeadCustomFieldsSection";
import { LeadAgeField } from "@/components/forms/fields/LeadAgeField";
import { LeadCnpjField } from "@/components/forms/fields/LeadCnpjField";
import { LeadRazaoSocialField } from "@/components/forms/fields/LeadRazaoSocialField";
import { LeadCurrentValueField } from "@/components/forms/fields/LeadCurrentValueField";
import { LeadEmailField } from "@/components/forms/fields/LeadEmailField";
import { LeadHealthPlanField } from "@/components/forms/fields/LeadHealthPlanField";
import { LeadNameField } from "@/components/forms/fields/LeadNameField";
import { LeadOngoingTreatmentField } from "@/components/forms/fields/LeadOngoingTreatmentField";
import { LeadPhoneField } from "@/components/forms/fields/LeadPhoneField";
import { LeadReferenceHospitalField } from "@/components/forms/fields/LeadReferenceHospitalField";
import type { LeadFormWithCustomFields } from "@/hooks/useForms";
import {
  getPendingRequiredFieldsFeedback,
  LEAD_REQUIRED_FIELD_ORDER,
} from "@/lib/validations/leadFormFeedback";

const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const parseExtraGuests = (value: string | undefined): string[] => {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(/[,;\s]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
        .filter((email) => isValidEmail(email))
    )
  );
};

const fieldSelectTriggerClassName = "";

type PublicLeadFormWithCustomFields = PublicLeadFormData & {
  customFields?: Record<string, unknown>;
};

const emptyFormValues: PublicLeadFormWithCustomFields = {
  name: "",
  phone: "",
  phoneCountry: "BR",
  email: "",
  cnpj: "",
  razaoSocial: "",
  age: "",
  currentHealthPlan: "",
  currentValue: "",
  referenceHospital: "",
  ongoingTreatment: "",
  additionalNotes: "",
  responsible: "",
  extraGuests: "",
  customFields: {},
};

function emptyCustomFields(definitions: LeadCustomFieldDefinitionDTO[]): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const definition of definitions) {
    values[definition.key] = definition.type === "boolean" ? false : definition.type === "multi_select" ? [] : "";
  }
  return values;
}

export function PublicLeadForm() {
  const {
    bootstrapStatus,
    bootstrapError,
    isSubmitted,
    retryBootstrap,
    resetForm,
  } = usePublicLeadFormContext();

  if (bootstrapStatus === "loading") {
    return <LeadFormSkeleton />;
  }

  if (bootstrapStatus === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-lg border p-6 text-center">
          <h2 className="text-lg font-semibold">Não foi possível carregar o formulário</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {bootstrapError || "Tente novamente em instantes."}
          </p>
          <Button className="mt-4" onClick={retryBootstrap}>
            Tentar novamente
          </Button>
        </div>
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="flex items-center justify-center gap-2">
            <Image
              src="/corretor-studio-icon.svg"
              alt="Corretor Studio"
              width={32}
              height={32}
              className="h-8 w-8"
              priority
            />
            <span className="text-lg font-semibold">Corretor Studio</span>
          </div>
          <div className="flex flex-col items-center gap-4 rounded-lg border p-8">
            <CheckCircle2 className="h-16 w-16 text-green-500" />
            <h2 className="text-xl font-semibold">Lead cadastrado com sucesso!</h2>
            <p className="text-sm text-muted-foreground">
              Suas informações foram recebidas e o lead foi adicionado ao sistema.
            </p>
            <Button variant="outline" onClick={resetForm}>
              Cadastrar outro lead
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <PublicLeadFormPage />;
}

/** Uma instância do formulário para a página toda: a aba Cotação lê e grava os mesmos campos do lead. */
function usePublicLeadFormInstance() {
  const { customFieldDefinitions } = usePublicLeadFormContext();

  const formSchema = useMemo(() => {
    if (customFieldDefinitions.length === 0) {
      return publicLeadFormSchema;
    }
    return publicLeadFormSchema.merge(buildLeadCustomFieldsSchema(customFieldDefinitions));
  }, [customFieldDefinitions]);

  const resolver = useMemo(() => zodResolver(formSchema), [formSchema]);

  const form = useForm<PublicLeadFormWithCustomFields>({
    resolver,
    mode: "onChange",
    defaultValues: emptyFormValues,
  });

  useEffect(() => {
    if (customFieldDefinitions.length === 0) return;

    form.setValue("customFields", emptyCustomFields(customFieldDefinitions), { shouldDirty: false, shouldValidate: false });
  }, [customFieldDefinitions, form]);

  return { form, formSchema };
}

type PublicLeadFormInstance = ReturnType<typeof usePublicLeadFormInstance>;

function PublicLeadFormHeader() {
  const { teamName } = usePublicLeadFormContext();
  return (
    <>
      <div className="flex items-center justify-center gap-2">
        <Image
          src="/corretor-studio-icon.svg"
          alt="Corretor Studio"
          width={32}
          height={32}
          className="h-8 w-8"
          priority
        />
        <span className="text-lg font-semibold">Corretor Studio</span>
      </div>

      {teamName ? (
        <div className="rounded-lg border bg-muted/30 px-4 py-3 text-center">
          <p className="text-sm text-muted-foreground">Este lead será adicionado ao time</p>
          <p className="text-base font-semibold">{teamName}</p>
        </div>
      ) : null}
    </>
  );
}

/** Com a cotação ligada no time, a página ganha as abas "Formulário de lead" e "Cotação". */
function PublicLeadFormPage() {
  const { quoteEnabled, teamId, legacySupabaseId, sdrs, customFieldDefinitions } = usePublicLeadFormContext();
  const instance = usePublicLeadFormInstance();
  const [tab, setTab] = useState<"lead" | "quote">("lead");
  // Muda a cada cliente novo: remonta o formulário e descarta reunião e transferência já escolhidas.
  const [clientRevision, setClientRevision] = useState(0);
  const sdrIds = useMemo(() => sdrs.map((sdr) => sdr.id), [sdrs]);

  const bridge = useMemo<LeadFormBridge>(
    () => ({
      read: () => instance.form.getValues(),
      apply: (patch) => {
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) continue;
          instance.form.setValue(key as keyof SharedLeadFields, value, { shouldDirty: true, shouldValidate: true });
        }
      },
      reset: () => {
        instance.form.reset({
          ...emptyFormValues,
          responsible: instance.form.getValues("responsible"),
          customFields: emptyCustomFields(customFieldDefinitions),
        });
        setClientRevision((revision) => revision + 1);
      },
      customFieldsError: () => {
        if (customFieldDefinitions.length === 0) return null;
        const validation = validateLeadCustomFieldsPayload(customFieldDefinitions, instance.form.getValues("customFields"), true);
        return validation.success ? null : (validation.errors[0] ?? "Confira os campos personalizados.");
      },
      showPendingFields: () => {
        setTab("lead");
        void instance.form.trigger("customFields");
      },
    }),
    [customFieldDefinitions, instance.form],
  );

  if (!quoteEnabled) {
    return (
      <div className="flex min-h-screen items-start justify-center bg-background p-4 pt-8">
        <div className="w-full max-w-2xl space-y-6">
          <PublicLeadFormHeader />
          <PublicLeadFormReady {...instance} />
        </div>
      </div>
    );
  }

  return (
    <PublicQuoteProvider teamId={teamId} legacySupabaseId={legacySupabaseId} sdrIds={sdrIds} leadForm={bridge}>
      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as "lead" | "quote")}
        className="flex min-h-screen flex-col bg-background pt-8"
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4">
          <PublicLeadFormHeader />
          <TabsList className="grid h-auto w-full grid-cols-2">
            <TabsTrigger value="lead" className="min-h-11 sm:min-h-9">
              Formulário de lead
            </TabsTrigger>
            <TabsTrigger value="quote" className="min-h-11 sm:min-h-9">
              Cotação
            </TabsTrigger>
          </TabsList>
        </div>
        {/* As duas abas ficam montadas: trocar de aba não apaga o que foi digitado. */}
        <TabsContent value="lead" forceMount className="mt-6 data-[state=inactive]:hidden">
          <div className="mx-auto w-full max-w-2xl px-4 pb-8">
            <PublicLeadFormReady key={clientRevision} {...instance} />
          </div>
        </TabsContent>
        <TabsContent value="quote" forceMount className="mt-6 flex-1 data-[state=inactive]:hidden">
          <QuoteTabActivation active={tab === "quote"} />
          <PublicQuoteContainer />
        </TabsContent>
      </Tabs>
    </PublicQuoteProvider>
  );
}

/** Ao abrir a aba Cotação, traz o que já foi digitado no formulário de lead. */
function QuoteTabActivation({ active }: { active: boolean }) {
  const { syncFromLeadForm } = usePublicQuote();
  useEffect(() => {
    if (active) syncFromLeadForm();
  }, [active, syncFromLeadForm]);
  return null;
}

function PublicLeadFormReady({ form, formSchema }: PublicLeadFormInstance) {
  const {
    healthPlans,
    healthPlansLoading,
    closers,
    sdrs,
    hasTransferTargets,
    customFieldDefinitions,
    isSubmitting,
    isSubmitted,
    submitLead,
    teamId,
  } = usePublicLeadFormContext();

  const [submitting, setSubmitting] = useState(false);
  const [isTransfer, setIsTransfer] = useState(false);
  const lastInvalidHashRef = useRef<string>("");
  const { ref: formEndRef, isInView: hasReachedFormEnd } = useIsInView({
    threshold: 0.2,
  });

  const [closerId, setCloserId] = useState("");
  const [meetingDate, setMeetingDate] = useState<Date | undefined>();
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingNotes, setMeetingNotes] = useState("");


  const watchedValues = form.watch();
  const watchedName = form.watch("name");
  const watchedResponsible = form.watch("responsible");
  const watchedExtraGuests = form.watch("extraGuests") || "";
  const extraGuestsError =
    typeof form.formState.errors.extraGuests?.message === "string"
      ? form.formState.errors.extraGuests.message
      : null;

  useEffect(() => {
    if (!watchedResponsible && sdrs.length === 1) {
      form.setValue("responsible", sdrs[0].id, { shouldValidate: true });
    }
  }, [watchedResponsible, sdrs, form]);

  const handleExtraGuestsChange = useCallback(
    (value: string) => {
      form.setValue("extraGuests", value, { shouldDirty: true, shouldValidate: true });
    },
    [form]
  );

  const submitFormData = useCallback(
    async (data: PublicLeadFormWithCustomFields, saveAsDraft: boolean) => {
      if (submitting || isSubmitting) return;
      setSubmitting(true);

      try {
        const hasMeeting = !saveAsDraft && !!(closerId && meetingDate && meetingTitle.trim());
        const hasPreSchedule = !saveAsDraft && isTransfer && !!meetingDate;
        const guests = parseExtraGuests(data.extraGuests);

        const result = await submitLead({
          name: data.name,
          email: data.email ?? "",
          phone: normalizeLeadPhoneDigits(data.phone || ""),
          phoneCountry: data.phoneCountry ?? "BR",
          cnpj: data.cnpj ? unmask(data.cnpj) : undefined,
          age: data.age ?? "",
          currentHealthPlan: data.currentHealthPlan ?? "",
          currentValue: data.currentValue ? parseCurrencyValue(data.currentValue) ?? undefined : undefined,
          referenceHospital: data.referenceHospital ?? "",
          currentTreatment: data.ongoingTreatment ?? "",
          notes: data.additionalNotes || undefined,
          assignedTo: data.responsible,
          closerId: hasMeeting ? closerId : undefined,
          meetingDate: hasPreSchedule
            ? meetingDate.toISOString()
            : hasMeeting
              ? meetingDate.toISOString()
              : undefined,
          meetingTitle: hasPreSchedule
            ? `Estudo Plano de Saúde: ${data.name}`
            : hasMeeting
              ? meetingTitle.trim()
              : undefined,
          meetingNotes: hasMeeting && meetingNotes ? meetingNotes : undefined,
          extraGuests: hasMeeting && guests.length > 0 ? guests : undefined,
          isTransfer: isTransfer || undefined,
          saveAsDraft,
          customFields:
            data.customFields && Object.keys(data.customFields).length > 0
              ? data.customFields
              : undefined,
        });

        if (result.isValid) {
          const message =
            result.successMessages[0] ||
            (saveAsDraft ? "Rascunho salvo com sucesso!" : "Lead cadastrado com sucesso!");
          toast.success(message);
          if (result.successMessages.some((item) => item.includes("não foi possível consultar a razão social"))) {
            toast.warning("Lead salvo, mas não foi possível consultar a razão social.");
          }
          clearQuoteDraft(teamId);
          form.reset(emptyFormValues);
          setCloserId("");
          setMeetingDate(undefined);
          setMeetingTitle("");
          setMeetingNotes("");
          setIsTransfer(false);
        } else {
          const errorMsg = result.errorMessages[0] || "Erro ao cadastrar lead";
          toast.error(errorMsg);
        }
      } catch (error) {
        console.error("[PublicLeadFormContainer] Erro ao submeter:", error);
        toast.error("Erro ao cadastrar lead. Tente novamente.");
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, isSubmitting, closerId, meetingDate, meetingTitle, meetingNotes, isTransfer, submitLead, form, teamId]
  );

  const handleInvalidSubmit = useCallback(async () => {
    if (submitting || isSubmitting) return;

    await form.trigger();
    const feedback = getPendingRequiredFieldsFeedback(
      formSchema,
      form.getValues(),
      LEAD_REQUIRED_FIELD_ORDER
    );

    if (!feedback.hasPendingFields) return;
    if (feedback.hash === lastInvalidHashRef.current) return;

    lastInvalidHashRef.current = feedback.hash;
    toast.error(feedback.message);

    if (feedback.firstPendingField) {
      try {
        form.setFocus(feedback.firstPendingField);
      } catch {
        // Some custom controls (e.g. Select) may not expose focus refs.
      }
    }
  }, [form, formSchema, isSubmitting, submitting]);

  const runSubmit = useCallback(
    (saveAsDraft: boolean) => {
      void form.handleSubmit(
        (data) => submitFormData(data, saveAsDraft),
        () => {
          void handleInvalidSubmit();
        }
      )();
    },
    [form, handleInvalidSubmit, submitFormData]
  );

  const isLoading = submitting || isSubmitting;
  const isSchemaValid = formSchema.safeParse(watchedValues).success;
  const hasManualBlockingErrors = Object.values(form.formState.errors).some((error) => {
    return (error as { type?: string } | undefined)?.type === "manual";
  });
  const isDraftDisabled =
    isLoading || sdrs.length === 0 || !isSchemaValid || hasManualBlockingErrors;
  const isSaveDisabled = isDraftDisabled;

  useEffect(() => {
    if (isSchemaValid) {
      lastInvalidHashRef.current = "";
    }
  }, [isSchemaValid]);

  useEffect(() => {
    if (!hasReachedFormEnd) return;
    if (!form.formState.isDirty) return;
    if (isSubmitted) return;
    if (isSchemaValid) return;
    if (isLoading) return;

    void handleInvalidSubmit();
  }, [
    form.formState.isDirty,
    handleInvalidSubmit,
    hasReachedFormEnd,
    isSchemaValid,
    isLoading,
    isSubmitted,
  ]);

  return (
        <Form {...form}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              runSubmit(false);
            }}
            className="space-y-6"
          >
            <div className="space-y-6 rounded-lg border p-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium">Dados do Lead</h3>
                  {hasTransferTargets && (
                    <Button
                      type="button"
                      size="sm"
                      variant={isTransfer ? "default" : "outline"}
                      onClick={() => {
                        setIsTransfer((previous) => {
                          const next = !previous;
                          if (next) {
                            setCloserId("");
                            setMeetingTitle("");
                            setMeetingNotes("");
                            setMeetingDate(undefined);
                          } else {
                            setMeetingDate(undefined);
                          }
                          return next;
                        });
                      }}
                      disabled={isLoading}
                    >
                      {isTransfer ? "Transferência ativa" : "Ativar transferência"}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <LeadNameField control={form.control} disabled={isLoading} />
                  <LeadPhoneField
                    control={form.control}
                    disabled={isLoading}
                    country={form.watch("phoneCountry") as import("libphonenumber-js/min").CountryCode}
                    onCountryChange={(phoneCountry) =>
                      form.setValue("phoneCountry", phoneCountry, { shouldDirty: true })
                    }
                  />
                  <LeadEmailField control={form.control} disabled={isLoading} />
                  <LeadCnpjField control={form.control} disabled={isLoading} />
                  <LeadRazaoSocialField
                    control={form.control}
                    disabled={isLoading}
                    isLookupPending={submitting || isSubmitting}
                  />
                  <LeadAgeField control={form.control} disabled={isLoading} />
                  <LeadHealthPlanField
                    control={form.control}
                    disabled={isLoading}
                    loading={healthPlansLoading}
                    options={healthPlans.map((plan) => ({
                      id: plan.id,
                      name: plan.name,
                      iconUrl: null,
                    }))}
                  />
                  <LeadCurrentValueField
                    control={form.control}
                    disabled={isLoading}
                    setValue={form.setValue}
                    setError={form.setError}
                    clearErrors={form.clearErrors}
                  />
                  <LeadReferenceHospitalField control={form.control} disabled={isLoading} />
                </div>

                <LeadOngoingTreatmentField control={form.control} disabled={isLoading} />
                <LeadAdditionalNotesField control={form.control} disabled={isLoading} />

                {customFieldDefinitions.length > 0 ? (
                  <div className="flex flex-col gap-4">
                    <Separator />
                    <h3 className="text-sm font-semibold text-foreground">Campos personalizados</h3>
                    <LeadCustomFieldsSection
                      form={form as import("react-hook-form").UseFormReturn<LeadFormWithCustomFields>}
                      definitions={customFieldDefinitions}
                    />
                  </div>
                ) : null}
              </div>

              {isTransfer && (
                <>
                  <Separator />
                  <div className="space-y-4">
                    <h3 className="text-sm font-medium">Pré-agendamento</h3>
                    <PreScheduleSection
                      meetingDate={meetingDate}
                      onMeetingDateChange={setMeetingDate}
                      disabled={isLoading}
                    />
                  </div>
                </>
              )}

              {!isTransfer && closers.length > 0 && (
                <>
                  <Separator />
                  <div className="space-y-4">
                    <h3 className="text-sm font-medium">Agendar Reunião</h3>
                    <SchedulingSection
                      leadName={watchedName || ""}
                      closerId={closerId}
                      onCloserIdChange={setCloserId}
                      meetingDate={meetingDate}
                      onMeetingDateChange={setMeetingDate}
                      meetingTitle={meetingTitle}
                      onMeetingTitleChange={setMeetingTitle}
                      meetingNotes={meetingNotes}
                      onMeetingNotesChange={setMeetingNotes}
                      extraGuests={watchedExtraGuests}
                      extraGuestsError={extraGuestsError}
                      onExtraGuestsChange={handleExtraGuestsChange}
                      disabled={isLoading}
                    />
                  </div>
                </>
              )}

              <Separator />
              <FormField
                control={form.control}
                name="responsible"
                render={({ field }) => {
                  const selectedSdr = sdrs.find((sdr) => sdr.id === field.value);
                  const isOnlyOneSdr = sdrs.length === 1;
                  const hasSdrOptions = sdrs.length > 0;

                  return (
                    <FormItem>
                      <FormLabel className="mb-1 block text-sm font-medium">
                        Responsável - SDR *{isOnlyOneSdr ? " (único disponível)" : ""}
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value}
                        disabled={isLoading || !hasSdrOptions}
                      >
                        <FormControl>
                          <SelectTrigger className={fieldSelectTriggerClassName}>
                            <SelectValue
                              placeholder={hasSdrOptions ? "Selecione um SDR" : "Nenhum SDR disponível"}
                            >
                              {selectedSdr && (
                                <div className="flex items-center gap-2">
                                  <Avatar className="size-5">
                                    <AvatarImage src={selectedSdr.avatarImageUrl || undefined} />
                                    <AvatarFallback className="text-xs">
                                      {getInitials(selectedSdr.name)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="truncate">{selectedSdr.name}</span>
                                </div>
                              )}
                            </SelectValue>
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {sdrs.map((sdr) => (
                            <SelectItem key={sdr.id} value={sdr.id}>
                              <div className="flex items-center gap-2">
                                <Avatar className="size-6">
                                  <AvatarImage src={sdr.avatarImageUrl || undefined} />
                                  <AvatarFallback className="text-xs">
                                    {getInitials(sdr.name)}
                                  </AvatarFallback>
                                </Avatar>
                                <span>{sdr.name}</span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {!hasSdrOptions && (
                        <p className="text-xs text-destructive">
                          Nenhum SDR disponível para este time.
                        </p>
                      )}
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </div>

            <SaveWithDraftButton
              className="w-full sm:[&>button]:flex-1"
              isLoading={isLoading}
              isSaveDisabled={isSaveDisabled}
              isDraftDisabled={isDraftDisabled}
              saveLabel="Cadastrar lead"
              loadingLabel="Cadastrando..."
              onSaveFull={() => runSubmit(false)}
              onSaveDraft={() => runSubmit(true)}
            />
            <div
              ref={formEndRef as React.RefObject<HTMLDivElement>}
              className="h-px w-full"
              aria-hidden="true"
            />
          </form>
        </Form>
  );
}
