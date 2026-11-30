"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  pricingSettingsFormSchema,
  type PricingSettingsForm,
} from "@impressaosua/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminApi } from "@/lib/api";
import { formatDate } from "@/lib/status-labels";

export default function PrecificacaoPage() {
  const queryClient = useQueryClient();
  const pricingQuery = useQuery({
    queryKey: ["admin-pricing"],
    queryFn: adminApi.getPricing,
  });

  const form = useForm<PricingSettingsForm>({
    resolver: zodResolver(pricingSettingsFormSchema),
    defaultValues: {
      filamentCostPerGram: 0.12,
      printerHourCost: 8,
      energyAndWearFactor: 1.15,
      profitMarginPct: 40,
      freeLoggedGenerationsLimit: 5,
    },
  });

  useEffect(() => {
    const p = pricingQuery.data;
    if (!p) return;
    form.reset({
      filamentCostPerGram: p.filamentCostPerGram,
      printerHourCost: p.printerHourCost,
      energyAndWearFactor: p.energyAndWearFactor,
      profitMarginPct: p.profitMarginPct,
      freeLoggedGenerationsLimit: p.freeLoggedGenerationsLimit,
    });
  }, [pricingQuery.data, form]);

  const saveMutation = useMutation({
    mutationFn: adminApi.updatePricing,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-pricing"] });
    },
  });

  return (
    <AdminShell requireAdmin>
      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Precificação
          </h1>
          <p className="text-sm text-muted-foreground">
            Custos ocultos usados no cálculo de orçamento. Apenas Administradores
            alteram estes valores.
          </p>
          {pricingQuery.data?.updatedAt ? (
            <p className="text-xs text-muted-foreground">
              Última atualização: {formatDate(pricingQuery.data.updatedAt)}
            </p>
          ) : null}
        </header>

        {pricingQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : null}

        <form
          className="grid max-w-2xl gap-4 sm:grid-cols-2"
          onSubmit={form.handleSubmit((values) => saveMutation.mutate(values))}
        >
          <div className="space-y-2">
            <Label htmlFor="filamentCostPerGram">Custo do filamento (R$/g)</Label>
            <Input
              id="filamentCostPerGram"
              type="number"
              step="0.0001"
              {...form.register("filamentCostPerGram", { valueAsNumber: true })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="printerHourCost">Custo da impressora (R$/h)</Label>
            <Input
              id="printerHourCost"
              type="number"
              step="0.01"
              {...form.register("printerHourCost", { valueAsNumber: true })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="energyAndWearFactor">Fator energia/desgaste</Label>
            <Input
              id="energyAndWearFactor"
              type="number"
              step="0.01"
              {...form.register("energyAndWearFactor", { valueAsNumber: true })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profitMarginPct">Margem de lucro (%)</Label>
            <Input
              id="profitMarginPct"
              type="number"
              step="0.1"
              {...form.register("profitMarginPct", { valueAsNumber: true })}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="freeLoggedGenerationsLimit">
              Limite de gerações grátis (logado sem compra)
            </Label>
            <Input
              id="freeLoggedGenerationsLimit"
              type="number"
              step="1"
              {...form.register("freeLoggedGenerationsLimit", {
                valueAsNumber: true,
              })}
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? "Salvando…" : "Salvar precificação"}
            </Button>
            {saveMutation.isError ? (
              <p className="mt-2 text-sm text-destructive">
                {(saveMutation.error as Error).message}
              </p>
            ) : null}
            {saveMutation.isSuccess ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Configurações atualizadas.
              </p>
            ) : null}
          </div>
        </form>
      </div>
    </AdminShell>
  );
}
