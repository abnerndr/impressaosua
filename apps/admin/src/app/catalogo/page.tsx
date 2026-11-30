"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  createCatalogItemSchema,
  type CatalogItem,
  type CreateCatalogItem,
} from "@impressaosua/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AdminShell } from "@/components/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, uploadViaPresign } from "@/lib/api";
import { formatBrl } from "@/lib/status-labels";

export default function CatalogoPage() {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const catalogQuery = useQuery({
    queryKey: ["admin-catalog"],
    queryFn: adminApi.listCatalog,
  });

  const form = useForm<CreateCatalogItem>({
    resolver: zodResolver(createCatalogItemSchema),
    defaultValues: {
      slug: "",
      title: "",
      description: "",
      category: "acessorios",
      basePrice: 49.9,
      estimatedFilamentG: 40,
      estimatedPrintHours: 3,
      images: [],
      previewGlbUrl: null,
      stlFileUrl: null,
      active: true,
    },
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createCatalogItem,
    onSuccess: async () => {
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof adminApi.updateCatalogItem>[1];
    }) => adminApi.updateCatalogItem(id, data),
    onSuccess: async () => {
      resetForm();
      await queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deleteCatalogItem,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-catalog"] });
    },
  });

  function resetForm() {
    setEditingId(null);
    form.reset({
      slug: "",
      title: "",
      description: "",
      category: "acessorios",
      basePrice: 49.9,
      estimatedFilamentG: 40,
      estimatedPrintHours: 3,
      images: [],
      previewGlbUrl: null,
      stlFileUrl: null,
      active: true,
    });
  }

  function startEdit(item: CatalogItem) {
    setEditingId(item.id);
    form.reset({
      slug: item.slug,
      title: item.title,
      description: item.description,
      category: item.category,
      basePrice: item.basePrice,
      estimatedFilamentG: item.estimatedFilamentG,
      estimatedPrintHours: item.estimatedPrintHours,
      images: item.images,
      previewGlbUrl: item.previewGlbUrl ?? null,
      stlFileUrl: item.stlFileUrl ?? null,
      active: item.active,
    });
  }

  async function handleImageUpload(file: File | null) {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadViaPresign(file, "catalog/images");
      const current = form.getValues("images") ?? [];
      form.setValue("images", [...current, url], { shouldValidate: true });
    } catch (error) {
      setUploadError((error as Error).message);
    } finally {
      setUploading(false);
    }
  }

  async function handleModelUpload(
    file: File | null,
    field: "previewGlbUrl" | "stlFileUrl",
  ) {
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const url = await uploadViaPresign(file, "catalog/models");
      form.setValue(field, url, { shouldValidate: true });
    } catch (error) {
      setUploadError((error as Error).message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <AdminShell>
      <div className="space-y-10">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">Catálogo</h1>
          <p className="text-sm text-muted-foreground">
            CRUD de itens prontos com upload de imagens e arquivos `.glb`/`.stl`.
            Filamento e horas ficam só no backoffice.
          </p>
        </header>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">
            {editingId ? "Editar item" : "Novo item"}
          </h2>
          <form
            className="grid gap-4 md:grid-cols-2"
            onSubmit={form.handleSubmit((values) => {
              if (editingId) {
                updateMutation.mutate({ id: editingId, data: values });
              } else {
                createMutation.mutate(values);
              }
            })}
          >
            <div className="space-y-2">
              <Label htmlFor="title">Título</Label>
              <Input id="title" {...form.register("title")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="slug">Slug</Label>
              <Input id="slug" {...form.register("slug")} />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="description">Descrição</Label>
              <Textarea id="description" {...form.register("description")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="category">Categoria</Label>
              <Input id="category" {...form.register("category")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="basePrice">Preço base (R$)</Label>
              <Input
                id="basePrice"
                type="number"
                step="0.01"
                {...form.register("basePrice", { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="estimatedFilamentG">Filamento (g)</Label>
              <Input
                id="estimatedFilamentG"
                type="number"
                step="0.1"
                {...form.register("estimatedFilamentG", { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="estimatedPrintHours">Horas de impressão</Label>
              <Input
                id="estimatedPrintHours"
                type="number"
                step="0.1"
                {...form.register("estimatedPrintHours", {
                  valueAsNumber: true,
                })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="imageUpload">Imagens</Label>
              <Input
                id="imageUpload"
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) =>
                  void handleImageUpload(e.target.files?.[0] ?? null)
                }
              />
              <p className="text-xs text-muted-foreground">
                {(form.watch("images") ?? []).length} imagem(ns) ·{" "}
                {(form.watch("images") ?? []).join(", ") || "nenhuma"}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="glbUpload">Preview GLB</Label>
              <Input
                id="glbUpload"
                type="file"
                accept=".glb,model/gltf-binary"
                disabled={uploading}
                onChange={(e) =>
                  void handleModelUpload(
                    e.target.files?.[0] ?? null,
                    "previewGlbUrl",
                  )
                }
              />
              <p className="truncate text-xs text-muted-foreground">
                {form.watch("previewGlbUrl") || "nenhum"}
              </p>
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="stlUpload">Arquivo STL</Label>
              <Input
                id="stlUpload"
                type="file"
                accept=".stl,model/stl,application/sla"
                disabled={uploading}
                onChange={(e) =>
                  void handleModelUpload(
                    e.target.files?.[0] ?? null,
                    "stlFileUrl",
                  )
                }
              />
              <p className="truncate text-xs text-muted-foreground">
                {form.watch("stlFileUrl") || "nenhum"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 md:col-span-2">
              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  updateMutation.isPending ||
                  uploading
                }
              >
                {editingId
                  ? updateMutation.isPending
                    ? "Salvando…"
                    : "Salvar alterações"
                  : createMutation.isPending
                    ? "Criando…"
                    : "Criar item"}
              </Button>
              {editingId ? (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancelar edição
                </Button>
              ) : null}
              {uploading ? (
                <span className="text-sm text-muted-foreground">
                  Enviando arquivo…
                </span>
              ) : null}
            </div>
            {uploadError ? (
              <p className="text-sm text-destructive md:col-span-2">
                {uploadError}
              </p>
            ) : null}
            {createMutation.isError ? (
              <p className="text-sm text-destructive md:col-span-2">
                {(createMutation.error as Error).message}
              </p>
            ) : null}
            {updateMutation.isError ? (
              <p className="text-sm text-destructive md:col-span-2">
                {(updateMutation.error as Error).message}
              </p>
            ) : null}
          </form>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-medium">Itens</h2>
          {catalogQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : null}
          <ul className="divide-y divide-border rounded-xl border border-border">
            {(catalogQuery.data ?? []).map((item) => (
              <li
                key={item.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">
                    {item.title}{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      · {item.active ? "ativo" : "inativo"}
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    /{item.slug} · {item.category} · {formatBrl(item.basePrice)}
                  </p>
                  <p className="text-sm">
                    Filamento {item.estimatedFilamentG}g ·{" "}
                    {item.estimatedPrintHours}h · {item.images.length} img
                    {item.previewGlbUrl ? " · GLB" : ""}
                    {item.stlFileUrl ? " · STL" : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => startEdit(item)}
                  >
                    Editar
                  </Button>
                  {item.active ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={deleteMutation.isPending}
                      onClick={() => deleteMutation.mutate(item.id)}
                    >
                      Desativar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({
                          id: item.id,
                          data: { active: true },
                        })
                      }
                    >
                      Reativar
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AdminShell>
  );
}
