"use client";

import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/reui/form";
import { BrazilianPhoneInput } from "./BrazilianPhoneInput";
import type { CountryCode } from "libphonenumber-js/min";
import { Control, FieldValues, Path } from "react-hook-form";

interface LeadPhoneFieldProps<T extends FieldValues> {
  control: Control<T>;
  disabled?: boolean;
  country?: CountryCode;
  onCountryChange?: (country: CountryCode) => void;
}

export function LeadPhoneField<T extends FieldValues>({
  control,
  disabled,
  country = "BR",
  onCountryChange,
}: LeadPhoneFieldProps<T>) {
  return (
    <FormField
      control={control}
      name={"phone" as Path<T>}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="mb-1 block text-sm font-medium">Telefone*</FormLabel>
          <FormControl>
            <BrazilianPhoneInput
              value={String(field.value || "")}
              country={country}
              onCountryChange={onCountryChange}
              onChange={field.onChange}
              placeholder="(11) 91234-1234"
              required
              disabled={disabled}
              maxLength={20}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
