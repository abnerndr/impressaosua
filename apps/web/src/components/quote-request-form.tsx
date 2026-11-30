"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ART_STYLE_LABELS,
  artStyleSchema,
  checkoutQuoteRequestSchema,
  type CheckoutQuoteRequest,
} from "@impressaosua/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { submitCheckout } from "@/lib/studio-api";

const styles = artStyleSchema.options;

type QuoteRequestFormProps = {
  artProjectId?: string;
  catalogItemId?: string;
  defaultStyle?: CheckoutQuoteRequest["style"];
};

export function QuoteRequestForm({
  artProjectId,
  catalogItemId,
  defaultStyle = "toy_box",
}: QuoteRequestFormProps) {
  const form = useForm<CheckoutQuoteRequest>({
    resolver: zodResolver(checkoutQuoteRequestSchema),
    defaultValues: {
      customerName: "",
      whatsapp: "",
      address: "",
      sizeCm: 12,
      style: defaultStyle,
      optionalPrompt: "",
      artProjectId,
      catalogItemId,
    },
  });

  const mutation = useMutation({ mutationFn: submitCheckout });

  return (
    <form
      className="flex w-full max-w-md flex-col gap-4"
      onSubmit={form.handleSubmit((values) =>
        mutation.mutate({
          ...values,
          artProjectId: artProjectId ?? values.artProjectId,
          catalogItemId: catalogItemId ?? values.catalogItemId,
        }),
      )}
    >
      <div className="space-y-2">
        <Label htmlFor="customerName">Nome</Label>
        <Input id="customerName" {...form.register("customerName")} />
        {form.formState.errors.customerName ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.customerName.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="whatsapp">WhatsApp</Label>
        <Input id="whatsapp" {...form.register("whatsapp")} />
        {form.formState.errors.whatsapp ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.whatsapp.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Endereço</Label>
        <Input id="address" {...form.register("address")} />
        {form.formState.errors.address ? (
          <p className="text-sm text-destructive">
            {form.formState.errors.address.message}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <Label htmlFor="sizeCm">Tamanho (cm)</Label>
        <Input
          id="sizeCm"
          type="number"
          min={5}
          max={40}
          {...form.register("sizeCm", { valueAsNumber: true })}
        />
      </div>

      {!artProjectId && !catalogItemId ? (
        <div className="space-y-2">
          <Label htmlFor="style">Estilo</Label>
          <select
            id="style"
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            {...form.register("style")}
          >
            {styles.map((style) => (
              <option key={style} value={style}>
                {ART_STYLE_LABELS[style]}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Enviando…" : "Solicitar orçamento"}
      </Button>

      {mutation.isSuccess ? (
        <p className="text-sm text-muted-foreground">{mutation.data.message}</p>
      ) : null}

      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {(mutation.error as Error).message}
        </p>
      ) : null}
    </form>
  );
}
