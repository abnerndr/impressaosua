"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ART_STYLE_LABELS,
  artStyleSchema,
  quoteRequestSchema,
  type QuoteRequest,
} from "@impressaosua/shared";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const styles = artStyleSchema.options;

async function submitQuote(data: QuoteRequest) {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"}/quotes`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );

  if (!response.ok) {
    throw new Error("Falha ao enviar orçamento");
  }

  return response.json() as Promise<{ received: boolean; styleLabel: string }>;
}

export function QuoteRequestForm() {
  const form = useForm<QuoteRequest>({
    resolver: zodResolver(quoteRequestSchema),
    defaultValues: {
      customerName: "",
      whatsapp: "",
      style: "toy_box",
      optionalPrompt: "",
    },
  });

  const mutation = useMutation({ mutationFn: submitQuote });

  return (
    <form
      className="flex w-full max-w-md flex-col gap-4"
      onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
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

      <div className="space-y-2">
        <Label htmlFor="optionalPrompt">Prompt opcional</Label>
        <Input id="optionalPrompt" {...form.register("optionalPrompt")} />
      </div>

      <Button type="submit" disabled={mutation.isPending}>
        {mutation.isPending ? "Enviando…" : "Solicitar orçamento"}
      </Button>

      {mutation.isSuccess ? (
        <p className="text-sm text-muted-foreground">
          Recebido — estilo: {mutation.data.styleLabel}
        </p>
      ) : null}

      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {(mutation.error as Error).message}
        </p>
      ) : null}
    </form>
  );
}
